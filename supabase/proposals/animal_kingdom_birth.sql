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
  perform 1 from public.profiles where id=owner_id for update;
  select * into strict h from animal_kingdom.pet_pregnancies
    where id=p_id and owner_profile_id=owner_id for update;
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
  delete from animal_kingdom.pregnancy_space_commitments s using animal_kingdom.housing_approvals a
    where s.pregnancy_id=p_id and a.profile_id=owner_id
      and s.property_id is not distinct from a.property_id and s.rental_id is not distinct from a.rental_id
    returning s.reserved_slots into slots;
  if slots is null or slots<h.expected_offspring or
    animal_kingdom.offspring_space_blockers(owner_id,h.breed_id,h.expected_offspring)
      is distinct from array['breeding_release_locked','offspring_reservation_not_implemented']::text[]
    then raise exception 'birth_housing_review_required'; end if;

  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id,
    birth_game_day_index,birth_calendar_days_per_month)
    select o.offspring_id,owner_id,h.breed_id,'Pup '||o.ordinal,'Pup '||o.ordinal,gen_random_uuid(),
      h.due_game_day,rate
    from animal_kingdom.offspring_plans o
    join animal_kingdom.offspring_personality_plans t using(pregnancy_id,ordinal)
    where o.pregnancy_id=p_id and o.ordinal between 1 and h.expected_offspring order by o.ordinal;
  get diagnostics n=row_count;
  if n<>h.expected_offspring then raise exception 'birth_plan_incomplete'; end if;
  update animal_kingdom.pet_pregnancies set completed_game_day=h.due_game_day where id=p_id;
  return n;
end $$;
revoke all on function animal_kingdom.complete_pet_birth(uuid) from public,anon,authenticated,service_role;
