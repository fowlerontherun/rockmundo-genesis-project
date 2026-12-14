-- Phase 1S candidate only, applied after Phase 1Q.
-- Game balance, not animal nutrition/medical advice. Only Syrian pilot enabled.
-- Basic care protects pets from inactivity; no illness, death, XP or charges.
create table public.pet_species_care_rules (
  species text primary key check(species in ('dog','cat','rabbit','guinea-pig','hamster')),
  feed_hours integer not null check(feed_hours between 1 and 24),
  play_hours integer not null check(play_hours between 1 and 24),
  nutrition_floor integer not null check(nutrition_floor between 0 and 100),
  happiness_floor integer not null check(happiness_floor between 0 and 100),
  nutrition_decay_per_hour integer not null check(nutrition_decay_per_hour between 1 and 10),
  happiness_decay_per_hour integer not null check(happiness_decay_per_hour between 1 and 10),
  bond_per_play integer not null check(bond_per_play between 1 and 10),
  play_energy_cost integer not null check(play_energy_cost between 1 and 100),
  energy_recovery_per_hour integer not null check(energy_recovery_per_hour between 1 and 100),
  companionship_required boolean not null,
  pilot_enabled boolean not null default false
);
insert into public.pet_species_care_rules values
  ('dog',8,4,60,50,2,3,2,25,10,false,false),
  ('cat',8,6,60,50,2,2,2,20,10,false,false),
  ('rabbit',6,6,65,55,2,2,2,15,10,true,false),
  ('guinea-pig',6,6,65,55,2,2,2,15,10,true,false),
  ('hamster',8,4,60,50,2,2,2,20,10,false,true);
alter table public.pet_species_care_rules enable row level security;
revoke all on public.pet_species_care_rules from public,anon,authenticated;
grant select on public.pet_species_care_rules to authenticated;
create policy species_care_rules_read on public.pet_species_care_rules for select to authenticated using(true);

alter table public.player_pets
  add column energy_after_play integer not null default 100 check(energy_after_play between 0 and 100),
  add column last_wellness_check_at timestamptz;

-- Read-only deterministic helper; caller supplies server timestamp.
-- At most 100 points recovered, avoiding huge elapsed-time integer casts.
create function public.pet_recovered_energy(p_energy integer,p_played_at timestamptz,p_now timestamptz,p_rate integer)
returns integer language sql immutable security invoker set search_path=pg_catalog as $$
  select least(100,greatest(0,p_energy)+
    least(100,greatest(0,floor(extract(epoch from (p_now-coalesce(p_played_at,p_now)))/3600)*p_rate))::integer);
$$;
revoke all on function public.pet_recovered_energy(integer,timestamptz,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.pet_recovered_energy(integer,timestamptz,timestamptz,integer) to authenticated;

-- Preserve existing RPC signature. Restrict all gameplay to Syrian pilot.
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
    and pp.breed_id='hamster:syrian' and r.pilot_enabled;
$$;

-- Health is a protected wellness indicator, not a disease/medical diagnosis.
-- Free wellness checks record the date only; no simulated illness or paid vet.
create function public.get_pet_health(p_profile_id uuid)
returns table(pet_id uuid,health integer,energy integer,wellness_check_ready boolean,last_wellness_check_at timestamptz)
language sql stable security invoker set search_path=pg_catalog as $$
  select pp.id,100,
    public.pet_recovered_energy(pp.energy_after_play,pp.last_played_at,now(),r.energy_recovery_per_hour),
    pp.last_wellness_check_at is null or pp.last_wellness_check_at<=now()-interval '24 hours',
    pp.last_wellness_check_at
  from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
  join public.pet_species_care_rules r on r.species=b.species
  where pp.profile_id=p_profile_id and pp.profile_id=public.current_active_player_profile_id()
    and pp.breed_id='hamster:syrian' and r.pilot_enabled;
$$;
revoke all on function public.get_pet_health(uuid) from public,anon,authenticated;
grant execute on function public.get_pet_health(uuid) to authenticated;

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
  select * into v_pet from public.player_pets pp where pp.id=p_pet_id and pp.profile_id=p_profile_id and pp.breed_id='hamster:syrian' for update;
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
-- Existing grants on replaced functions remain unchanged.
