alter table public.frinder_npc_marriage_receipts add column divorced_at timestamptz;
alter table public.frinder_npc_marriage_receipts add column anniversaries_claimed integer not null default 0 check(anniversaries_claimed>=0);
create function public.frinder_marriage_milestone(p_actor uuid,p_name text,p_action text default 'read')
returns jsonb language plpgsql security definer set search_path='' as $$
declare bond public.romantic_relationships%rowtype; receipt public.frinder_npc_marriage_receipts%rowtype;
 years_elapsed integer; due_at timestamptz; gain int; relief int;
begin
 if auth.uid() is null or p_name is null or p_name not in ('Maya','Eli','June','Sam','Alex','Nia') then raise exception 'Unavailable'; end if;
 perform 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null for update;
 if not found then raise exception 'Character unavailable'; end if;
 select * into bond from public.romantic_relationships where partner_a_id=p_actor and partner_a_type='player'
 and partner_b_type='npc' and partner_b_id=md5('rockmundo:frinder:v1:'||p_name)::uuid
 and metadata->>'source'='frinder' for update;
 if not found then raise exception 'Relationship unavailable'; end if;
 select * into receipt from public.frinder_npc_marriage_receipts where romance_id=bond.id and profile_id=p_actor for update;
 if not found then raise exception 'Marriage receipt unavailable'; end if;
 years_elapsed:=greatest(0,extract(year from age(now() at time zone 'UTC',receipt.completed_at at time zone 'UTC'))::int);
 due_at:=((receipt.completed_at at time zone 'UTC')+make_interval(years=>years_elapsed+1)) at time zone 'UTC';
 if p_action='divorce' then
 if receipt.divorced_at is null then
 if not bond.is_active or bond.stage<>'married' then raise exception 'Active marriage required'; end if;
 update public.romantic_relationships set is_active=false,stage='divorced',ended_by=p_actor,end_reason='divorce',stage_changed_at=now(),updated_at=now() where id=bond.id;
 update public.frinder_npc_marriage_receipts set divorced_at=now() where romance_id=bond.id returning * into receipt;
 insert into public.romantic_events(romance_id,event_type,old_stage,new_stage,description)
 values(bond.id,'romance_ended','married','divorced','NPC marriage ended by the player.');
 end if;
 elsif p_action='celebrate' then
 if receipt.divorced_at is not null or not bond.is_active or bond.stage<>'married' then raise exception 'Active marriage required'; end if;
 if years_elapsed<1 or receipt.anniversaries_claimed>=years_elapsed then raise exception 'Anniversary unavailable'; end if;
 gain:=least(10,100-bond.commitment_score); relief:=least(10,bond.tension_score);
 update public.romantic_relationships set commitment_score=commitment_score+gain,tension_score=tension_score-relief,updated_at=now() where id=bond.id;
 update public.frinder_npc_marriage_receipts set anniversaries_claimed=years_elapsed where romance_id=bond.id returning * into receipt;
 insert into public.romantic_events(romance_id,event_type,description,commitment_change,tension_change)
 values(bond.id,'anniversary','Celebrated wedding anniversary '||years_elapsed,gain,-relief);
 elsif p_action is distinct from 'read' then raise exception 'Unknown action'; end if;
 return jsonb_build_object('married_at',receipt.completed_at,'divorced_at',receipt.divorced_at,
 'years_elapsed',years_elapsed,'next_anniversary',due_at,'celebrated_year',receipt.anniversaries_claimed,
 'can_celebrate',receipt.divorced_at is null and bond.is_active and bond.stage='married' and years_elapsed>receipt.anniversaries_claimed);
end $$;
revoke all on function public.frinder_marriage_milestone(uuid,text,text) from public,anon;
grant execute on function public.frinder_marriage_milestone(uuid,text,text) to authenticated;
