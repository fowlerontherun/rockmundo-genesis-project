create function public.frinder_npc(p_actor uuid,p_name text,p_interest text,p_action text default 'read',p_date text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  npc uuid;
  favourite text;
  disliked text;
  score int;
  bond public.romantic_relationships%rowtype;
  gain int;
begin
  if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid()
      and age>=18 and is_active and deleted_at is null) then raise exception 'An active adult character is required'; end if;
  select pref,avoid into favourite,disliked from (values
    ('Maya','Live gig','Coffee'),('Eli','Coffee','Live gig'),
    ('June','Walk','Coffee'),('Sam','Walk','Live gig'),
    ('Alex','Live gig','Walk'),('Nia','Coffee','Walk')
  ) as cast_list(person,pref,avoid) where person=p_name;
  if not found or p_interest is null or p_interest not in ('Coffee','Walk','Live gig') then raise exception 'Unknown preference'; end if;
  npc:=md5('rockmundo:frinder:v1:'||p_name)::uuid;
  score:=case p_interest when favourite then 90 when disliked then 40 else 65 end;
  if p_action<>'read' then perform 1 from public.profiles where id=p_actor for update; end if;
  select * into bond from public.romantic_relationships
    where partner_a_id=p_actor and partner_b_id=npc and partner_b_type='npc';
  if p_action='like' then
    if bond.id is not null then raise exception 'Already connected or ended'; end if;
    if score<60 then return jsonb_build_object('score',score,'declined',true); end if;
    insert into public.romantic_relationships(partner_a_id,partner_b_id,partner_b_type,partner_b_name,
      initiated_by,compatibility_score,attraction_score,metadata)
    values(p_actor,npc,'npc',p_name,p_actor,score,score,jsonb_build_object('source','frinder','interest',p_interest))
    returning * into bond;
  elsif p_action in ('date','end') then
    if bond.is_active is not true or bond.stage not in ('flirting','dating','exclusive') then
      raise exception 'No current Frinder match'; end if;
    if p_action='end' then
      update public.romantic_relationships set is_active=false,stage='separated',ended_by=p_actor,
        end_reason='breakup',stage_changed_at=now(),updated_at=now() where id=bond.id returning * into bond;
    else
      if p_date is null or p_date not in ('Coffee','Walk','Live gig') then raise exception 'Choose a date'; end if;
      gain:=case p_date when favourite then 20 when disliked then 5 else 10 end;
      update public.romantic_relationships set
        commitment_score=least(100,commitment_score+gain),
        passion_score=least(100,passion_score+gain/5),
        stage_changed_at=case when stage='flirting' then now() else stage_changed_at end,
        stage=case when stage='flirting' then 'dating' else stage end,
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('frinder_date',p_date,'frinder_gain',least(gain,100-commitment_score)),
        last_date_at=now(),updated_at=now()
      where id=bond.id and is_active and stage in ('flirting','dating','exclusive')
        and (last_date_at is null or last_date_at<=now()-interval '24 hours') returning * into bond;
      if not found then raise exception 'Date unavailable'; end if;
    end if;
  elsif p_action is distinct from 'read' then raise exception 'Unknown action';
  end if;
  return jsonb_build_object('score',coalesce(bond.compatibility_score,score),'stage',case when bond.is_active=false then 'ended' else bond.stage end,
    'commitment',bond.commitment_score,'last',bond.metadata->>'frinder_date','gain',bond.metadata->>'frinder_gain',
    'ready',bond.last_date_at is null or bond.last_date_at<=now()-interval '24 hours',
    'next',bond.last_date_at+interval '24 hours');
end $$;
revoke all on function public.frinder_npc(uuid,text,text,text,text) from public,anon;
grant execute on function public.frinder_npc(uuid,text,text,text,text) to authenticated;
