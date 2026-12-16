-- A separate explicit consent step, not merely a shared date suggestion.
alter table public.frinder_choices add column romance_consent boolean not null default false;

create function public.frinder_start_romance(p_actor uuid,p_target uuid,p_consent boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.frinder_choices%rowtype;
 b public.frinder_choices%rowtype;
 bond uuid;
 target_name text;
begin
 if auth.uid() is null or p_actor=p_target or p_consent is null or not exists(
 select 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null)
 then raise exception 'Character unavailable'; end if;
 perform 1 from public.frinder_members where id in(p_actor,p_target) order by id for update;
 select coalesce(nullif(display_name,''),'Musician') into target_name from public.profiles
 where id=p_target and user_id<>auth.uid() and age>=18 and is_active and deleted_at is null;
 if not found or exists(select 1 from public.player_blocks where removed_at is null and
 (blocker_id,blocked_id) in ((p_actor,p_target),(p_target,p_actor))) then raise exception 'Profile unavailable'; end if;
 select * into a from public.frinder_choices where actor=p_actor and target=p_target;
 select * into b from public.frinder_choices where actor=p_target and target=p_actor;
 if a.choice is distinct from 'like' or b.choice is distinct from 'like' then raise exception 'Match required'; end if;
 if p_consent and (a.outing is null or a.outing is distinct from b.outing) then raise exception 'Agree on a date first'; end if;
 select id into bond from public.romantic_relationships where partner_a_type='player' and partner_b_type='player'
 and ((partner_a_id=p_actor and partner_b_id=p_target) or (partner_a_id=p_target and partner_b_id=p_actor))
 order by created_at desc limit 1;
 if bond is not null then return jsonb_build_object('existing',true,'romance_id',bond); end if;
 update public.frinder_choices set romance_consent=p_consent where actor=p_actor and target=p_target;
 if p_consent and b.romance_consent then
 insert into public.romantic_relationships(partner_a_id,partner_b_id,partner_b_name,stage,initiated_by,metadata)
 values(p_actor,p_target,target_name,'flirting',p_target,jsonb_build_object('source','frinder','suggested_date',a.outing))
 returning id into bond;
 insert into public.romantic_events(romance_id,event_type,new_stage,description)
 values(bond,'romance_started','flirting','Both characters agreed to begin a romance through Frinder.');
 update public.frinder_choices set romance_consent=false where (actor,target) in ((p_actor,p_target),(p_target,p_actor));
 end if;
 return jsonb_build_object('romance_id',bond,'pending',p_consent and bond is null);
end $$;
revoke all on function public.frinder_start_romance(uuid,uuid,boolean) from public,anon;
grant execute on function public.frinder_start_romance(uuid,uuid,boolean) to authenticated;

-- Any change to the agreed date invalidates both consents, including withdrawal.
create function public.frinder_clear_romance_consent() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.outing is distinct from new.outing or old.choice is distinct from new.choice then
 new.romance_consent:=false;
 update public.frinder_choices set romance_consent=false where actor=old.target and target=old.actor and romance_consent;
 end if;
 return new;
end $$;
revoke all on function public.frinder_clear_romance_consent() from public,anon,authenticated;
create trigger frinder_reset_consent before update of outing,choice on public.frinder_choices
for each row execute function public.frinder_clear_romance_consent();

-- Read consent only for currently visible mutual matches.
create function public.frinder_romance_status(p_actor uuid,p_target uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.frinder_choices%rowtype; b public.frinder_choices%rowtype;
 bond public.romantic_relationships%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null)
 or not exists(select 1 from public.profiles where id=p_target and user_id<>auth.uid() and age>=18 and is_active and deleted_at is null)
 or exists(select 1 from public.player_blocks where removed_at is null and (blocker_id,blocked_id) in ((p_actor,p_target),(p_target,p_actor)))
 then raise exception 'Profile unavailable'; end if;
 select * into a from public.frinder_choices where actor=p_actor and target=p_target;
 select * into b from public.frinder_choices where actor=p_target and target=p_actor;
 if a.choice is distinct from 'like' or b.choice is distinct from 'like' then raise exception 'Match required'; end if;
 select * into bond from public.romantic_relationships where partner_a_type='player' and partner_b_type='player'
 and ((partner_a_id=p_actor and partner_b_id=p_target) or (partner_a_id=p_target and partner_b_id=p_actor))
 order by created_at desc limit 1;
 return jsonb_build_object('mine',a.romance_consent,'theirs',b.romance_consent,
 'agreed',a.outing is not null and a.outing=b.outing,'romance_id',bond.id,'active',bond.is_active);
end $$;
revoke all on function public.frinder_romance_status(uuid,uuid) from public,anon;
grant execute on function public.frinder_romance_status(uuid,uuid) to authenticated;

-- Restrictive policies protect player-player consent without changing legacy NPC writes.
-- Server-owned SECURITY DEFINER functions retain the ability to perform validated mutations.
create policy frinder_no_direct_player_romance_insert on public.romantic_relationships
as restrictive for insert to authenticated
with check (partner_b_type <> 'player' and coalesce(metadata->>'source','') <> 'frinder');
create policy frinder_no_direct_player_romance_update on public.romantic_relationships
as restrictive for update to authenticated
using (partner_b_type <> 'player' and coalesce(metadata->>'source','') <> 'frinder')
with check (partner_b_type <> 'player' and coalesce(metadata->>'source','') <> 'frinder');
create policy frinder_no_direct_player_romance_delete on public.romantic_relationships
as restrictive for delete to authenticated
using (partner_b_type <> 'player' and coalesce(metadata->>'source','') <> 'frinder');
create policy frinder_no_direct_player_event_insert on public.romantic_events
as restrictive for insert to authenticated
with check (exists(select 1 from public.romantic_relationships r where r.id=romance_id
and r.partner_b_type <> 'player' and coalesce(r.metadata->>'source','') <> 'frinder'));

-- Either participant may leave an early romance, even after blocking or leaving discovery.
create function public.frinder_end_player_romance(p_actor uuid,p_romance uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare bond public.romantic_relationships%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid()) then
 raise exception 'Character unavailable'; end if;
 select * into bond from public.romantic_relationships where id=p_romance
 and partner_a_type='player' and partner_b_type='player'
 and p_actor in (partner_a_id,partner_b_id) and metadata->>'source'='frinder' for update;
 if not found then raise exception 'Relationship unavailable'; end if;
 if not bond.is_active then return jsonb_build_object('stage',bond.stage,'active',false); end if;
 if bond.stage not in ('flirting','dating','exclusive') then raise exception 'Use the separation or marriage process'; end if;
 update public.romantic_relationships set stage='separated',is_active=false,
 ended_by=p_actor,end_reason='breakup',stage_changed_at=now(),updated_at=now() where id=bond.id;
 insert into public.romantic_events(romance_id,event_type,old_stage,new_stage,description)
 values(bond.id,'romance_ended',bond.stage,'separated','A character ended the relationship.');
 return jsonb_build_object('stage','separated','active',false);
end $$;
revoke all on function public.frinder_end_player_romance(uuid,uuid) from public,anon;
grant execute on function public.frinder_end_player_romance(uuid,uuid) to authenticated;

create table public.frinder_date_requests (
 romance_id uuid primary key references public.romantic_relationships(id) on delete cascade,
 proposer uuid not null, activity text not null check(activity in ('Coffee','Dinner','Live gig','Walk')),
 request_id uuid not null default gen_random_uuid(), expires_at timestamptz not null default now()+interval '24 hours'
);
alter table public.frinder_date_requests enable row level security;
revoke all on public.frinder_date_requests from public,anon,authenticated;
create function public.frinder_shared_date(p_actor uuid,p_romance uuid,p_action text default 'read',p_activity text default null,p_request uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare bond public.romantic_relationships%rowtype; pending public.frinder_date_requests%rowtype;
 other_id uuid; gain int; passion int; relief int; completed boolean:=false;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null)
 then raise exception 'Character unavailable'; end if;
 select * into bond from public.romantic_relationships where id=p_romance and partner_a_type='player' and partner_b_type='player'
 and p_actor in (partner_a_id,partner_b_id) and metadata->>'source'='frinder' and is_active
 and stage in ('flirting','dating','exclusive') for update;
 if not found then raise exception 'Relationship unavailable'; end if;
 other_id:=case when p_actor=bond.partner_a_id then bond.partner_b_id else bond.partner_a_id end;
 if not exists(select 1 from public.profiles where id=other_id and user_id<>auth.uid() and age>=18 and is_active and deleted_at is null)
 or exists(select 1 from public.player_blocks where removed_at is null and (blocker_id,blocked_id) in ((p_actor,other_id),(other_id,p_actor)))
 then raise exception 'Partner unavailable'; end if;
 select * into pending from public.frinder_date_requests where romance_id=bond.id and expires_at>now();
 if p_action='propose' then
 if bond.last_date_at>now()-interval '24 hours' then raise exception 'Date cooldown'; end if;
 if pending.request_id is not null then raise exception 'Respond to current invitation first'; end if;
 if p_activity is null or p_activity not in ('Coffee','Dinner','Live gig','Walk') then raise exception 'Choose an activity'; end if;
 insert into public.frinder_date_requests(romance_id,proposer,activity) values(bond.id,p_actor,p_activity)
 on conflict(romance_id) do update set proposer=excluded.proposer,activity=excluded.activity,request_id=gen_random_uuid(),expires_at=now()+interval '24 hours';
 elsif p_action in ('accept','cancel') then
 if pending.request_id is null or p_request is distinct from pending.request_id then raise exception 'Invitation expired or changed'; end if;
 if p_action='accept' then
 if pending.proposer= p_actor or pending.proposer<>other_id then raise exception 'Only your partner can accept'; end if;
 if bond.last_date_at>now()-interval '24 hours' then raise exception 'Date cooldown'; end if;
 gain:=case pending.activity when 'Dinner' then 12 when 'Live gig' then 10 else 8 end;
 passion:=case pending.activity when 'Dinner' then 8 when 'Live gig' then 6 when 'Walk' then 4 else 3 end;
 relief:=case pending.activity when 'Dinner' then 8 when 'Walk' then 6 when 'Live gig' then 4 else 5 end;
 update public.romantic_relationships set commitment_score=least(100,commitment_score+gain),
 passion_score=least(100,passion_score+passion),tension_score=greatest(0,tension_score-relief),
 attraction_score=least(100,attraction_score+3),
 last_date_at=now(),updated_at=now() where id=bond.id returning * into bond;
 insert into public.romantic_events(romance_id,event_type,description,commitment_change,passion_change,tension_change)
 values(bond.id,'date','Completed a simulated shared date: '||pending.activity,gain,passion,-relief);
 completed:=true;
 end if;
 delete from public.frinder_date_requests where romance_id=bond.id;
 elsif p_action is distinct from 'read' then raise exception 'Unknown action'; end if;
 select * into pending from public.frinder_date_requests where romance_id=bond.id and expires_at>now();
 return jsonb_build_object('request_id',pending.request_id,'activity',pending.activity,'mine',pending.proposer=p_actor,
 'expires_at',pending.expires_at,'next',bond.last_date_at+interval '24 hours','completed',completed,
 'commitment',bond.commitment_score,'passion',bond.passion_score,'tension',bond.tension_score);
end $$;
revoke all on function public.frinder_shared_date(uuid,uuid,text,text,uuid) from public,anon;
grant execute on function public.frinder_shared_date(uuid,uuid,text,text,uuid) to authenticated;

-- Explicit mutual stage progression, independently of discovery membership.
create table public.frinder_stage_requests (
 romance_id uuid primary key references public.romantic_relationships(id) on delete cascade,
 proposer uuid not null, next_stage text not null check(next_stage in ('dating','exclusive')),
 request_id uuid not null default gen_random_uuid(), expires_at timestamptz not null default now()+interval '48 hours'
);
alter table public.frinder_stage_requests enable row level security;
revoke all on public.frinder_stage_requests from public,anon,authenticated;
create function public.frinder_progress_romance(p_actor uuid,p_romance uuid,p_action text default 'read',p_request uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare bond public.romantic_relationships%rowtype; pending public.frinder_stage_requests%rowtype;
 other_id uuid; next_stage text; eligible boolean:=false;
begin
 if auth.uid() is null or not exists(select 1 from public.profiles where id=p_actor and user_id=auth.uid() and age>=18 and is_active and deleted_at is null)
 then raise exception 'Character unavailable'; end if;
 select * into bond from public.romantic_relationships where id=p_romance and partner_a_type='player' and partner_b_type='player'
 and p_actor in (partner_a_id,partner_b_id) and metadata->>'source'='frinder' and is_active for update;
 if not found then raise exception 'Relationship unavailable'; end if;
 other_id:=case when p_actor=bond.partner_a_id then bond.partner_b_id else bond.partner_a_id end;
 if not exists(select 1 from public.profiles where id=other_id and user_id<>auth.uid() and age>=18 and is_active and deleted_at is null)
 or exists(select 1 from public.player_blocks where removed_at is null and (blocker_id,blocked_id) in ((p_actor,other_id),(other_id,p_actor)))
 then raise exception 'Partner unavailable'; end if;
 next_stage:=case bond.stage when 'flirting' then 'dating' when 'dating' then 'exclusive' end;
 eligible:=case next_stage when 'dating' then bond.commitment_score>=10 and bond.last_date_at is not null
 when 'exclusive' then bond.commitment_score>=60 and bond.attraction_score>=60 and bond.passion_score>=60 and bond.tension_score<=25 else false end;
 select * into pending from public.frinder_stage_requests where romance_id=bond.id and expires_at>now();
 if p_action='propose' then
 if not eligible or pending.request_id is not null then raise exception 'Progression unavailable'; end if;
 insert into public.frinder_stage_requests(romance_id,proposer,next_stage) values(bond.id,p_actor,next_stage)
 on conflict(romance_id) do update set proposer=excluded.proposer,next_stage=excluded.next_stage,request_id=gen_random_uuid(),expires_at=now()+interval '48 hours';
 elsif p_action in ('accept','cancel') then
 if pending.request_id is null or p_request is distinct from pending.request_id then raise exception 'Invitation expired or changed'; end if;
 if p_action='accept' then
 if pending.proposer is distinct from other_id or not eligible or pending.next_stage is distinct from next_stage then raise exception 'Progression unavailable'; end if;
 if next_stage='exclusive' then
 -- Serialize competing commitments involving either character.
 perform 1 from public.profiles where id in (p_actor,other_id) order by id for update;
 if exists(select 1 from public.romantic_relationships r where r.id<>bond.id and r.is_active
 and r.stage in ('exclusive','public_relationship','engaged','married')
 and ((r.partner_a_type='player' and r.partner_a_id in (p_actor,other_id)) or (r.partner_b_type='player' and r.partner_b_id in (p_actor,other_id))))
 then raise exception 'An existing commitment must be resolved first'; end if;
 end if;
 update public.romantic_relationships set stage=next_stage,stage_changed_at=now(),updated_at=now() where id=bond.id;
 insert into public.romantic_events(romance_id,event_type,old_stage,new_stage,description)
 values(bond.id,'stage_advance',bond.stage,next_stage,'Both characters agreed to progress their relationship.');
 end if;
 delete from public.frinder_stage_requests where romance_id=bond.id;
 elsif p_action is distinct from 'read' then raise exception 'Unknown action'; end if;
 select * into bond from public.romantic_relationships where id=p_romance;
 select * into pending from public.frinder_stage_requests where romance_id=bond.id and expires_at>now();
 next_stage:=case bond.stage when 'flirting' then 'dating' when 'dating' then 'exclusive' end;
 eligible:=case next_stage when 'dating' then bond.commitment_score>=10 and bond.last_date_at is not null
 when 'exclusive' then bond.commitment_score>=60 and bond.attraction_score>=60 and bond.passion_score>=60 and bond.tension_score<=25 else false end;
 return jsonb_build_object('stage',bond.stage,'next_stage',next_stage,'eligible',eligible,'request_id',pending.request_id,
 'mine',pending.proposer=p_actor,'expires_at',pending.expires_at,'attraction',bond.attraction_score);
end $$;
revoke all on function public.frinder_progress_romance(uuid,uuid,text,uuid) from public,anon;
grant execute on function public.frinder_progress_romance(uuid,uuid,text,uuid) to authenticated;
