-- Phase 1V candidate. Individual lifespans and immutable memorial snapshots.
-- No scheduler or production activation; retirement remains disabled by default.
alter table public.player_pets
  add column memorialized_at timestamptz,
  add column memorial_age_game_days integer check(memorial_age_game_days>=0),
  add constraint pet_memorial_pair check((memorialized_at is null)=(memorial_age_game_days is null));

create table animal_kingdom.pet_lifetimes (
  pet_id uuid primary key references public.player_pets(id) on delete cascade,
  lifespan_game_days integer not null check(lifespan_game_days>0)
);
alter table animal_kingdom.pet_lifetimes enable row level security;
revoke all on animal_kingdom.pet_lifetimes from public,anon,authenticated,service_role;

-- Stable once assigned, bounded by the breed catalogue at adoption.
-- Keep the exact natural lifespan private, not a countdown visible to players.
create function animal_kingdom.initialize_pet_lifetime()
returns trigger language plpgsql security definer set search_path=pg_catalog as $lifetime$
declare
  v_min integer;
  v_max integer;
begin
  if new.breed_id<>'hamster:syrian' then return new; end if;
  select ceil(b.lifespan_min_years*360)::integer,floor(b.lifespan_max_years*360)::integer
    into strict v_min,v_max from public.pet_breeds b where b.id=new.breed_id;
  insert into animal_kingdom.pet_lifetimes(pet_id,lifespan_game_days)
    values(new.id,v_min+mod(abs(hashtext(new.id::text)::bigint),v_max-v_min+1)::integer)
    on conflict(pet_id) do nothing;
  return new;
end $lifetime$;
revoke all on function animal_kingdom.initialize_pet_lifetime() from public,anon,authenticated,service_role;
create trigger initialize_pet_lifetime after insert on public.player_pets
for each row execute function animal_kingdom.initialize_pet_lifetime();
insert into animal_kingdom.pet_lifetimes(pet_id,lifespan_game_days)
select pp.id,ceil(b.lifespan_min_years*360)::integer+
  mod(abs(hashtext(pp.id::text)::bigint),floor(b.lifespan_max_years*360)::integer-ceil(b.lifespan_min_years*360)::integer+1)::integer
from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
where pp.breed_id='hamster:syrian' on conflict(pet_id) do nothing;

create table animal_kingdom.lifetime_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.lifetime_control(singleton) values(true);
alter table animal_kingdom.lifetime_control enable row level security;
revoke all on animal_kingdom.lifetime_control from public,anon,authenticated,service_role;

-- Existing ownership row is the memorial; preserve its original adoption
-- request and name. Prevent accidental updates through older care paths.
create function animal_kingdom.protect_pet_memorial()
returns trigger language plpgsql set search_path=pg_catalog as $memorial$
begin
  if old.memorialized_at is not null and new is distinct from old then
    raise exception 'pet_memorial_immutable';
  end if;
  return new;
end $memorial$;
revoke all on function animal_kingdom.protect_pet_memorial() from public,anon,authenticated,service_role;
create trigger protect_pet_memorial before update on public.player_pets
for each row execute function animal_kingdom.protect_pet_memorial();

-- Backend-only single-pet transition; no timestamp, cause or age supplied
-- by the caller. Inactivity, nutrition, health and boarding cannot cause it.
-- No automatic job installed. Enable only after UI and lifecycle review.
create function animal_kingdom.memorialize_natural_lifespan(p_pet_id uuid)
returns boolean language plpgsql security definer set search_path=pg_catalog as $end_life$
declare
  v_profile uuid;
  v_pet public.player_pets;
  v_limit integer;
  v_rate numeric;
  v_count integer;
  v_age integer;
  v_at timestamptz;
  g record;
begin
  perform 1 from animal_kingdom.lifetime_control where singleton and enabled for share;
  if not found then return false; end if;
  -- Serialize with calendar reconfiguration before evaluating irreversible age.
  lock table public.game_calendar_config in share mode;
  select profile_id into v_profile from public.player_pets where id=p_pet_id;
  if not found then return false; end if;
  perform 1 from public.profiles where id=v_profile and deleted_at is null and died_at is null for update;
  if not found then return false; end if;
  select * into v_pet from public.player_pets where id=p_pet_id and profile_id=v_profile for update;
  if not found or v_pet.memorialized_at is not null or v_pet.breed_id<>'hamster:syrian' then return false; end if;
  select lifespan_game_days into v_limit from animal_kingdom.pet_lifetimes where pet_id=p_pet_id;
  if not found then return false; end if;
  select count(*)::integer,min(real_world_days_per_game_month::numeric) into v_count,v_rate
    from public.game_calendar_config where is_active;
  if v_count<>1 or v_rate is null or v_rate<1 or v_pet.birth_calendar_days_per_month is distinct from v_rate
    or v_pet.birth_game_day_index is null then return false; end if;
  v_at:=clock_timestamp();
  select * into strict g from public.rockmundo_game_date_at(v_at);
  v_age:=(g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1-v_pet.birth_game_day_index;
  if v_age<v_limit then return false; end if;
  update public.player_pets set memorialized_at=v_at,memorial_age_game_days=v_age where id=p_pet_id;
  update animal_kingdom.emergency_boarding set returned_at=greatest(v_at,admitted_at)
    where pet_id=p_pet_id and returned_at is null;
  return true;
end $end_life$;
revoke all on function animal_kingdom.memorialize_natural_lifespan(uuid) from public,anon,authenticated,service_role;
grant execute on function animal_kingdom.memorialize_natural_lifespan(uuid) to service_role;

-- Retired companions do not consume adoption capacity or receive care/boarding.
-- Existing privileges and idempotent adoption request lookup are retained.
create or replace function animal_kingdom.adopt(p_profile_id uuid,p_breed_id text,p_name text,p_request_id uuid)
returns public.player_pets language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_pet public.player_pets;
  v_capacity integer;
  v_name text := btrim(p_name);
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  -- Serialize all pet writes for this character and recheck ownership under lock.
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if p_request_id is null or v_name is null or char_length(v_name) not between 1 and 40 or v_name ~ '[[:cntrl:]]' then
    raise exception 'invalid_adoption_request' using errcode='22023';
  end if;
  select * into v_pet from public.player_pets where profile_id=p_profile_id and adoption_request_id=p_request_id;
  if found then
    if v_pet.breed_id is distinct from p_breed_id or v_pet.adoption_name is distinct from v_name then
      raise exception 'adoption_request_conflict' using errcode='22023';
    end if;
    return v_pet;
  end if;
  -- One provisional slot, only a solitary hamster when explicitly enabled.
  -- Other species require the subsequent housing, care and companionship model.
  perform 1 from public.pet_breeds where id=p_breed_id and id='hamster:syrian' and adoption_enabled for share;
  if not found then raise exception 'adoption_unavailable'; end if;
  select capacity into v_capacity from animal_kingdom.adoption_capacity where profile_id=p_profile_id for share;
  if coalesce(v_capacity,0) <= (select count(*) from public.player_pets where profile_id=p_profile_id and memorialized_at is null) then
    raise exception 'pet_capacity_reached';
  end if;
  if not animal_kingdom.has_approved_housing(p_profile_id) then
    raise exception 'pet_housing_not_approved';
  end if;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
  values(p_profile_id,p_breed_id,v_name,v_name,p_request_id) returning * into v_pet;
  return v_pet;
end;
$$;

create or replace function animal_kingdom.rename_pet(p_profile_id uuid,p_pet_id uuid,p_name text)
returns public.player_pets language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_pet public.player_pets;
  v_name text := btrim(p_name);
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if p_pet_id is null or v_name is null or char_length(v_name) not between 1 and 40 or v_name ~ '[[:cntrl:]]' then
    raise exception 'invalid_pet_name' using errcode='22023';
  end if;
  update public.player_pets set name=v_name where id=p_pet_id and profile_id=p_profile_id and memorialized_at is null returning * into v_pet;
  if not found then raise exception 'pet_not_found' using errcode='42501'; end if;
  return v_pet;
end $$;

create or replace function public.get_pet_welfare(p_profile_id uuid)
returns table(pet_id uuid,nutrition integer,happiness integer,bond integer,feed_ready boolean,play_ready boolean)
language sql stable security invoker set search_path=pg_catalog as $$
  select pp.id,
    greatest(r.nutrition_floor,100-least(100,greatest(0,floor(extract(epoch from (now()-coalesce(pp.last_fed_at,pp.adopted_at)))/3600)*r.nutrition_decay_per_hour))::integer),
    greatest(r.happiness_floor,100-least(100,greatest(0,floor(extract(epoch from (now()-coalesce(pp.last_played_at,pp.adopted_at)))/3600)*r.happiness_decay_per_hour))::integer),
    pp.bond,
    pp.last_fed_at is null or pp.last_fed_at<=now()-make_interval(hours=>r.feed_hours),
    (pp.last_played_at is null or pp.last_played_at<=now()-make_interval(hours=>r.play_hours))
      and public.pet_recovered_energy(pp.energy_after_play,pp.last_played_at,now(),r.energy_recovery_per_hour)>=r.play_energy_cost
  from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
  join public.pet_species_care_rules r on r.species=b.species
  where pp.profile_id=p_profile_id and pp.profile_id=public.current_active_player_profile_id()
    and pp.breed_id='hamster:syrian' and pp.memorialized_at is null and r.pilot_enabled;
$$;

create or replace function public.get_pet_health(p_profile_id uuid)
returns table(pet_id uuid,health integer,energy integer,wellness_check_ready boolean,last_wellness_check_at timestamptz)
language sql stable security invoker set search_path=pg_catalog as $$
  select pp.id,100,
    public.pet_recovered_energy(pp.energy_after_play,pp.last_played_at,now(),r.energy_recovery_per_hour),
    pp.last_wellness_check_at is null or pp.last_wellness_check_at<=now()-interval '24 hours',
    pp.last_wellness_check_at
  from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
  join public.pet_species_care_rules r on r.species=b.species
  where pp.profile_id=p_profile_id and pp.profile_id=public.current_active_player_profile_id()
    and pp.breed_id='hamster:syrian' and pp.memorialized_at is null and r.pilot_enabled;
$$;

create or replace function animal_kingdom.perform_basic_care(p_profile_id uuid,p_pet_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_now timestamptz;
  v_pet public.player_pets;
  v_rule public.pet_species_care_rules;
  v_energy integer;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if p_action is null or p_action not in ('feed','play','wellness_check') or p_pet_id is null then
    raise exception 'invalid_care_action' using errcode='22023';
  end if;
  select * into v_pet from public.player_pets pp where pp.id=p_pet_id and pp.profile_id=p_profile_id and pp.breed_id='hamster:syrian' and pp.memorialized_at is null for update;
  if not found then raise exception 'pet_not_found' using errcode='42501'; end if;
  select * into v_rule from public.pet_species_care_rules where species='hamster' and pilot_enabled for share;
  if not found then raise exception 'pet_care_unavailable'; end if;
  if not animal_kingdom.has_approved_housing(p_profile_id)
    or exists(select 1 from animal_kingdom.emergency_boarding eb where eb.pet_id=p_pet_id and eb.returned_at is null) then
    raise exception 'pet_care_requires_home';
  end if;
  v_now:=clock_timestamp();
  if p_action='feed' then
    update public.player_pets set last_fed_at=v_now where id=p_pet_id
      and (last_fed_at is null or last_fed_at<=v_now-make_interval(hours=>v_rule.feed_hours));
  elsif p_action='wellness_check' then
    update public.player_pets set last_wellness_check_at=v_now where id=p_pet_id
      and (last_wellness_check_at is null or last_wellness_check_at<=v_now-interval '24 hours');
  else
    v_energy:=public.pet_recovered_energy(v_pet.energy_after_play,v_pet.last_played_at,v_now,v_rule.energy_recovery_per_hour);
    if v_energy<v_rule.play_energy_cost then return false; end if;
    update public.player_pets set last_played_at=v_now,bond=least(100,bond+v_rule.bond_per_play),
      energy_after_play=v_energy-v_rule.play_energy_cost where id=p_pet_id
      and (last_played_at is null or last_played_at<=v_now-make_interval(hours=>v_rule.play_hours));
  end if;
  return found;
end $$;

create or replace function animal_kingdom.reconcile_emergency_boarding(p_profile_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_housed boolean;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  v_housed := animal_kingdom.has_approved_housing(p_profile_id);
  if v_housed then
    update animal_kingdom.emergency_boarding eb set returned_at=greatest(clock_timestamp(),eb.admitted_at)
    from public.player_pets pp where pp.id=eb.pet_id and pp.profile_id=p_profile_id and pp.memorialized_at is null and eb.returned_at is null;
  else
    insert into animal_kingdom.emergency_boarding(pet_id)
    select pp.id from public.player_pets pp where pp.profile_id=p_profile_id and pp.memorialized_at is null
    on conflict(pet_id) where returned_at is null do nothing;
  end if;
end $$;

create or replace function animal_kingdom.pet_care_status(p_profile_id uuid)
returns table(pet_id uuid,care_status text)
language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_housed boolean;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for share;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  v_housed := animal_kingdom.has_approved_housing(p_profile_id);
  return query select pp.id,
    case when v_housed and eb.id is not null then 'return_home_available'
         when v_housed then 'approved_home'
         when eb.id is not null then 'temporary_boarding'
         else 'temporary_care_required' end::text
    from public.player_pets pp
    left join animal_kingdom.emergency_boarding eb on eb.pet_id=pp.id and eb.returned_at is null
    where pp.profile_id=p_profile_id and pp.memorialized_at is null order by pp.id;
end $$;

create or replace function animal_kingdom.admit_offline_boarding_batch(p_after uuid default null,p_limit integer default 50)
returns table(processed integer,admitted integer,next_after uuid)
language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_profile uuid;
  v_processed integer := 0;
  v_admitted integer := 0;
  v_inserted integer;
  v_last uuid;
begin
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid_boarding_batch_limit' using errcode='22023';
  end if;
  -- Visit every living, non-deleted character with pets, even if not selected.
  -- Lock in UUID order, using the same profile-first order as player actions.
  for v_profile in
    select p.id from public.profiles p
    where p.deleted_at is null and p.died_at is null
      and (p_after is null or p.id>p_after)
      and exists(select 1 from public.player_pets pp where pp.profile_id=p.id and pp.memorialized_at is null)
    order by p.id limit p_limit for update of p
  loop
    v_processed := v_processed+1;
    v_last := v_profile;
    if not animal_kingdom.has_approved_housing(v_profile) then
      insert into animal_kingdom.emergency_boarding(pet_id)
      select pp.id from public.player_pets pp where pp.profile_id=v_profile and pp.memorialized_at is null
      on conflict(pet_id) where returned_at is null do nothing;
      get diagnostics v_inserted = row_count;
      v_admitted := v_admitted+v_inserted;
    end if;
  end loop;
  return query select v_processed,v_admitted,case when v_processed=p_limit then v_last else null::uuid end;
end $$;

create or replace function animal_kingdom.pet_life_stage(p_profile_id uuid)
returns table(pet_id uuid,age_game_days integer,life_stage text,birthday_game_month integer,birthday_game_day integer,lifespan_min_game_days integer,lifespan_max_game_days integer,calendar_aligned boolean)
language plpgsql stable security definer set search_path=pg_catalog as $life$
declare
  v_rate numeric;
  v_count integer;
  v_today integer;
  g record;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id()
    or not exists(select 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid() and p.is_active is true and p.deleted_at is null and p.died_at is null) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  select count(*)::integer,min(real_world_days_per_game_month::numeric) into v_count,v_rate
    from public.game_calendar_config where is_active;
  if v_count=1 and v_rate>=1 then
    select * into strict g from public.rockmundo_game_date_at(now());
    v_today:=(g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1;
  end if;
  return query
  with ages as (
    select pp.id,pp.birth_game_day_index as birth_index,pp.memorialized_at,
      case when pp.memorialized_at is not null then pp.memorial_age_game_days
      when v_today is not null and pp.birth_calendar_days_per_month=v_rate and v_today>=pp.birth_game_day_index
        then v_today-pp.birth_game_day_index else null end as age_days,
      ceil(b.lifespan_min_years*360)::integer as min_days,
      floor(b.lifespan_max_years*360)::integer as max_days
    from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
    where pp.profile_id=p_profile_id and pp.breed_id='hamster:syrian'
  )
  select a.id,a.age_days,
    case when a.memorialized_at is not null then 'memorial'
         when a.age_days is null then 'calendar_review_required'
         when a.age_days<120 then 'young'
         when a.age_days<ceil(a.min_days*0.75) then 'adult'
         else 'senior' end::text,
    (a.birth_index%360)/30+1,a.birth_index%30+1,a.min_days,a.max_days,a.age_days is not null and (a.memorialized_at is not null or v_today is not null)
  from ages a order by a.id;
end $life$;
