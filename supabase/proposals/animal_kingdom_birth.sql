-- Disposable pilot only. No client endpoint, worker or automatic activation.
alter table animal_kingdom.pet_genomes drop constraint pet_genomes_origin_check,
  add constraint pet_genomes_origin_check check(origin in ('founder','offspring'));

-- Apply inherited values on first insert, before immutable records exist.
create or replace function animal_kingdom.initialize_pet_appearance()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
  if new.breed_id='hamster:syrian' then
    insert into public.pet_appearances(pet_id,variant_id)
    values(new.id,coalesce((select coat_id from animal_kingdom.offspring_plans where offspring_id=new.id),
      animal_kingdom.syrian_appearance_v1(new.id)));
  end if;
  return new;
end $$;

create or replace function animal_kingdom.initialize_pet_personality()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
  if new.breed_id='hamster:syrian' then
    insert into public.pet_personalities(pet_id,trait)
    values(new.id,coalesce((select t.trait from animal_kingdom.offspring_plans o
      join animal_kingdom.offspring_personality_plans t using(pregnancy_id,ordinal)
      where o.offspring_id=new.id),animal_kingdom.syrian_personality_v1(new.id)));
  end if;
  return new;
end $$;

create or replace function animal_kingdom.initialize_founder_genome()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare
  o animal_kingdom.offspring_plans;
begin
  select * into o from animal_kingdom.offspring_plans where offspring_id=new.pet_id;
  if found then
    if o.coat_id<>new.variant_id then raise exception 'birth_coat_mismatch'; end if;
    insert into animal_kingdom.pet_genomes(pet_id,sex,pigment_a,pigment_b,band_a,band_b,origin)
      values(new.pet_id,o.sex,o.pigment_a,o.pigment_b,o.band_a,o.band_b,'offspring');
    insert into animal_kingdom.pet_parentage(pet_id,parent_a,parent_b,generation)
      select new.pet_id,h.mother_pet_id,h.father_pet_id,greatest(m.generation,f.generation)+1
      from animal_kingdom.pet_pregnancies h
      join animal_kingdom.pet_parentage m on m.pet_id=h.mother_pet_id
      join animal_kingdom.pet_parentage f on f.pet_id=h.father_pet_id
      where h.id=o.pregnancy_id;
    if not found then raise exception 'birth_parentage_unavailable'; end if;
  elsif exists(select 1 from public.player_pets where id=new.pet_id and breed_id='hamster:syrian') then
    perform animal_kingdom.seed_founder_genome(new.pet_id,new.variant_id);
  end if;
  return new;
end $$;

-- Nursery stays use existing free boarding, care restrictions and memorial cleanup.
alter table animal_kingdom.emergency_boarding add column nursery boolean not null default false;

-- Call with the owner locked, after converting any birth hold into owned pets.
-- Boarded animals already count as living pets. Include other promised spaces.
create function animal_kingdom.nursery_home_ready(p_owner uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare
  capacity integer;
  needed bigint;
begin
  if animal_kingdom.has_approved_housing(p_owner) is distinct from true then return false; end if;
  select b.separate_enclosures into capacity
    from animal_kingdom.breeding_housing_approvals b
    join animal_kingdom.housing_approvals a using(profile_id)
    where b.profile_id=p_owner and b.breed_id='hamster:syrian' and b.nursery_approved
      and b.property_id is not distinct from a.property_id and b.rental_id is not distinct from a.rental_id
    for share of a,b;
  if not found then return false; end if;
  select (select count(*) from public.player_pets where profile_id=p_owner and memorialized_at is null)
    + (select coalesce(sum(s.reserved_slots),0) from animal_kingdom.pregnancy_space_commitments s
       join animal_kingdom.pet_pregnancies h on h.id=s.pregnancy_id where h.owner_profile_id=p_owner)
    + (select coalesce(sum(reserved_slots),0) from animal_kingdom.offspring_space_reservations
       where profile_id=p_owner and expires_at>clock_timestamp()) into needed;
  return capacity>=needed;
end $$;
revoke all on function animal_kingdom.nursery_home_ready(uuid) from public,anon,authenticated,service_role;

-- Fail closed until the dog module provides its housing checks.
create function animal_kingdom.dog_nursery_ready(p_owner uuid)
returns boolean language sql security invoker set search_path=pg_catalog as $$ select false $$;
revoke all on function animal_kingdom.dog_nursery_ready(uuid) from public,anon,authenticated,service_role;

create or replace function animal_kingdom.reconcile_emergency_boarding(p_profile_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_housed boolean;
  nursery_ready boolean:=false;
  dog_ready boolean:=false;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  v_housed := animal_kingdom.has_approved_housing(p_profile_id);
  if v_housed then
    if exists(select 1 from animal_kingdom.emergency_boarding eb
      join public.player_pets pp on pp.id=eb.pet_id where pp.profile_id=p_profile_id
      and eb.nursery and eb.returned_at is null) then
      dog_ready:=animal_kingdom.dog_nursery_ready(p_profile_id);
      nursery_ready:=animal_kingdom.nursery_home_ready(p_profile_id);
    end if;
    update animal_kingdom.emergency_boarding eb set returned_at=greatest(clock_timestamp(),eb.admitted_at)
    from public.player_pets pp where pp.id=eb.pet_id and pp.profile_id=p_profile_id and pp.memorialized_at is null and eb.returned_at is null
      and (not eb.nursery or case when pp.breed_id='dog:mixed' then dog_ready else nursery_ready end);
  else
    insert into animal_kingdom.emergency_boarding(pet_id)
    select pp.id from public.player_pets pp where pp.profile_id=p_profile_id and pp.memorialized_at is null
    on conflict(pet_id) where returned_at is null do nothing;
  end if;
end $$;

-- Internal only. Lock the owner before the pregnancy to serialize housing changes.
create function animal_kingdom.complete_pet_birth(p_id uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog as $$
declare
  h animal_kingdom.pet_pregnancies;
  owner_id uuid;
  today integer;
  n integer;
  rate numeric;
  slots integer;
begin
  select owner_profile_id into strict owner_id from animal_kingdom.pet_pregnancies where id=p_id;
  perform 1 from public.profiles where id=owner_id and deleted_at is null and died_at is null for update;
  if not found then raise exception 'birth_owner_unavailable'; end if;
  select * into strict h from animal_kingdom.pet_pregnancies
    where id=p_id and owner_profile_id=owner_id for update;
  if h.breed_id<>'hamster:syrian' then raise exception 'species_birth_unavailable'; end if;
  if h.completed_game_day is not null then return h.expected_offspring; end if;
  select real_world_days_per_game_month into strict rate from public.game_calendar_config where is_active for share;
  if rate is distinct from h.calendar_days_per_month then raise exception 'birth_calendar_changed'; end if;
  select (game_year-1)*360+(game_month-1)*30+game_day-1 into strict today
    from public.rockmundo_game_date_at(now());
  if today is null or today<h.due_game_day then raise exception 'birth_not_due'; end if;
  perform 1 from public.player_pets where id=h.mother_pet_id and profile_id=owner_id
    and breed_id=h.breed_id and memorialized_at is null for update;
  if not found then raise exception 'birth_mother_unavailable'; end if;

  -- Remove the hold inside this transaction to avoid double counting it.
  -- Any exception restores the hold and rolls back every sibling.
  delete from animal_kingdom.pregnancy_space_commitments where pregnancy_id=p_id
    returning reserved_slots into slots;
  if slots is null or slots<h.expected_offspring then raise exception 'birth_commitment_invalid'; end if;

  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id,
    birth_game_day_index,birth_calendar_days_per_month)
    select o.offspring_id,owner_id,h.breed_id,'Pup '||o.ordinal,'Pup '||o.ordinal,gen_random_uuid(),
      h.due_game_day,rate
    from animal_kingdom.offspring_plans o
    join animal_kingdom.offspring_personality_plans t using(pregnancy_id,ordinal)
    where o.pregnancy_id=p_id and o.ordinal between 1 and h.expected_offspring order by o.ordinal;
  get diagnostics n=row_count;
  if n<>h.expected_offspring then raise exception 'birth_plan_incomplete'; end if;
  if not animal_kingdom.nursery_home_ready(owner_id) then
    insert into animal_kingdom.emergency_boarding(pet_id,nursery)
      select offspring_id,true from animal_kingdom.offspring_plans where pregnancy_id=p_id;
  end if;
  update animal_kingdom.pet_pregnancies set completed_game_day=h.due_game_day where id=p_id;
  return n;
end $$;
revoke all on function animal_kingdom.complete_pet_birth(uuid) from public,anon,authenticated,service_role;
