-- Undeployed fictional lifecycle candidate. No start, birth, payment or
-- offspring mutation endpoint. No scheduler. Game balance, not animal advice.
create table animal_kingdom.gestation_rules (
  breed_id text primary key references public.pet_breeds(id),
  gestation_game_days integer not null check(gestation_game_days between 1 and 360)
);
insert into animal_kingdom.gestation_rules values('hamster:syrian',18);
alter table animal_kingdom.gestation_rules enable row level security;
revoke all on animal_kingdom.gestation_rules from public,anon,authenticated,service_role;

-- Durable lifecycle records must outlive tentative invitation holds. No
-- pregnancy begins automatically on invitation acceptance or reservation.
create table animal_kingdom.pet_pregnancies (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null unique,
  mother_pet_id uuid not null references public.player_pets(id) on delete cascade,
  father_pet_id uuid not null,
  owner_profile_id uuid not null references public.profiles(id) on delete cascade,
  breed_id text not null references public.pet_breeds(id) check(breed_id in ('hamster:syrian','dog:mixed')),
  calendar_days_per_month numeric not null check(calendar_days_per_month>=1),
  started_game_day integer not null check(started_game_day between 0 and 1000000000),
  gestation_game_days integer not null check(gestation_game_days between 1 and 360),
  recovery_game_days integer not null check(recovery_game_days between 1 and 3600),
  expected_offspring integer not null check(expected_offspring between 1 and 32),
  due_game_day integer generated always as (started_game_day+gestation_game_days) stored,
  completed_game_day integer check(completed_game_day between 0 and 1000000000),
  recovery_until_game_day integer generated always as (completed_game_day+recovery_game_days) stored,
  check(mother_pet_id<>father_pet_id),
  check(completed_game_day is null or completed_game_day>=started_game_day+gestation_game_days)
);
alter table animal_kingdom.pet_pregnancies enable row level security;
revoke all on animal_kingdom.pet_pregnancies from public,anon,authenticated,service_role;
create unique index pet_one_active_pregnancy on animal_kingdom.pet_pregnancies(mother_pet_id)
  where completed_game_day is null;
create index pet_pregnancy_recovery_idx on animal_kingdom.pet_pregnancies(mother_pet_id,completed_game_day);

-- Pure timing calculator. No status changes, births or welfare penalties.
-- Invalid calendar anchors or backwards time require manual review.
create function animal_kingdom.gestation_stage_v1(p_today integer,p_rate numeric,p_anchor_rate numeric,
  p_started integer,p_due integer,p_completed integer,p_recovery_until integer)
returns text language sql immutable security invoker set search_path=pg_catalog as $stage$
  select case
    when p_today is null or p_rate is null or p_anchor_rate is null or p_rate<1
      or p_rate is distinct from p_anchor_rate or p_started is null or p_due is null
      or p_today<p_started or p_due<=p_started
      or (p_completed is not null and (p_completed<p_due or p_completed>p_today
        or p_recovery_until is null or p_recovery_until<=p_completed))
      or (p_completed is null and p_recovery_until is not null) then 'calendar_review_required'
    when p_completed is null and p_today<p_due then 'gestating'
    when p_completed is null then 'birth_review_required'
    when p_today<p_recovery_until then 'recovering'
    else 'recovery_complete' end;
$stage$;
revoke all on function animal_kingdom.gestation_stage_v1(integer,numeric,numeric,integer,integer,integer,integer) from public,anon,authenticated,service_role;

-- Internal diagnostic only; all stored history checked, not just last row.
-- No pregnancy history is not a breeding approval.
create function animal_kingdom.pet_recovery_blockers(p_pet uuid)
returns text[] language plpgsql stable security invoker set search_path=pg_catalog as $recovery$
declare
  v_rate numeric;
  v_count integer;
  v_today integer;
  g record;
  stages text[];
  blockers text[]:=array[]::text[];
begin
  if not exists(select 1 from public.player_pets where id=p_pet and memorialized_at is null) then
    return array['pet_unavailable'];
  end if;
  select count(*)::integer,min(real_world_days_per_game_month::numeric) into v_count,v_rate
    from public.game_calendar_config where is_active;
  if v_count<>1 or v_rate is null or v_rate<1 then return array['calendar_review_required']; end if;
  select * into strict g from public.rockmundo_game_date_at(now());
  v_today:=(g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1;
  select coalesce(array_agg(animal_kingdom.gestation_stage_v1(v_today,v_rate,h.calendar_days_per_month,
    h.started_game_day,h.due_game_day,h.completed_game_day,h.recovery_until_game_day)),array[]::text[])
    into stages from animal_kingdom.pet_pregnancies h where h.mother_pet_id=p_pet;
  if 'calendar_review_required'=any(stages) then blockers:=array_append(blockers,'calendar_review_required'); end if;
  if stages && array['gestating','birth_review_required'] then blockers:=array_append(blockers,'pregnancy_unresolved'); end if;
  if 'recovering'=any(stages) then blockers:=array_append(blockers,'recovery_in_progress'); end if;
  return blockers;
end $recovery$;
revoke all on function animal_kingdom.pet_recovery_blockers(uuid) from public,anon,authenticated,service_role;

-- Read-only active character summary. Never expose plans, parental genomes or other owners.
create function public.get_pet_pregnancy_status(p_profile_id uuid)
returns table(mother_id uuid,stage text,days_left integer,duration integer)
language plpgsql stable security definer set search_path=pg_catalog as $$
declare
  rate numeric;
  today integer;
begin
  if auth.uid() is null or p_profile_id is null
    or p_profile_id is distinct from public.current_active_player_profile_id()
    or not exists(select 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
      and p.is_active and p.deleted_at is null and p.died_at is null)
    then raise exception 'active_profile_required' using errcode='42501'; end if;
  select min(real_world_days_per_game_month) into rate from public.game_calendar_config where is_active having count(*)=1;
  if rate>=1 then
    select (game_year-1)*360+(game_month-1)*30+game_day-1 into strict today from public.rockmundo_game_date_at(now());
  end if;
  return query
    with latest as (
      select distinct on (h.mother_pet_id) h.*
      from animal_kingdom.pet_pregnancies h join public.player_pets m on m.id=h.mother_pet_id
      where h.owner_profile_id=p_profile_id and m.profile_id=p_profile_id and m.memorialized_at is null
      order by h.mother_pet_id,h.started_game_day desc,h.id
    ), status as (
      select l.*,animal_kingdom.gestation_stage_v1(today,rate,l.calendar_days_per_month,
        l.started_game_day,l.due_game_day,l.completed_game_day,l.recovery_until_game_day) as phase from latest l
    )
    select s.mother_pet_id,s.phase,
      case s.phase when 'gestating' then s.due_game_day-today when 'recovering' then s.recovery_until_game_day-today end,
      case s.phase when 'gestating' then s.gestation_game_days when 'recovering' then s.recovery_game_days end
    from status s where s.phase<>'recovery_complete';
end $$;
revoke all on function public.get_pet_pregnancy_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_pet_pregnancy_status(uuid) to authenticated;

-- Only current parties see open requests. Never disclose another character's
-- identifiers, hidden genetics, accommodation or care history.
create function public.get_pet_invitations(p_profile_id uuid)
returns table(invitation_id uuid,incoming boolean,own_pet text,other_pet text,
  other_breed text,status text,expires_at timestamptz,accept_enabled boolean)
language plpgsql stable security definer set search_path=pg_catalog as $$
begin
  if not animal_kingdom.invitation_actor(p_profile_id) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  return query
    select i.id,i.recipient_profile_id=p_profile_id,m.name,o.name,b.name,i.state,i.expires_at,
      exists(select 1 from animal_kingdom.breeding_invitation_control where enabled)
    from animal_kingdom.breeding_invitations i
    join public.player_pets m on m.id=case when i.sender_profile_id=p_profile_id then i.sender_pet_id else i.recipient_pet_id end
    join public.player_pets o on o.id=case when i.sender_profile_id=p_profile_id then i.recipient_pet_id else i.sender_pet_id end
    join public.pet_breeds b on b.id=o.breed_id
    where p_profile_id in(i.sender_profile_id,i.recipient_profile_id) and m.profile_id=p_profile_id
      and o.profile_id=case when i.sender_profile_id=p_profile_id then i.recipient_profile_id else i.sender_profile_id end
      and i.state in ('pending','accepted') and i.expires_at>now()
      and not exists(select 1 from animal_kingdom.pet_pregnancies h where h.invitation_id=i.id)
    order by i.expires_at,i.id;
end $$;
revoke all on function public.get_pet_invitations(uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_pet_invitations(uuid) to authenticated;

create function public.respond_pet_invitation(p_profile_id uuid,p_invitation uuid,p_action text)
returns text language plpgsql security definer set search_path=pg_catalog as $$
declare
  result text;
begin
  result:=animal_kingdom.respond_breeding_invitation(p_profile_id,p_invitation,p_action);
  -- The helper holds the invitation lock. Roll back any stale response after start.
  if exists(select 1 from animal_kingdom.pet_pregnancies where invitation_id=p_invitation)
    then raise exception 'invitation_already_committed'; end if;
  return result;
end $$;
revoke all on function public.respond_pet_invitation(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.respond_pet_invitation(uuid,uuid,text) to authenticated;
