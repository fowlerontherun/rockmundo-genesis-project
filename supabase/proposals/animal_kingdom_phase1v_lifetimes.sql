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
