-- Disposable fixture, all changes rolled back.
begin;
do $test$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  u uuid := '20000000-0000-0000-0000-000000000001';
  home uuid := '43000000-0000-0000-0000-000000000002';
  old_pet public.player_pets;
  new_pet public.player_pets;
  v_target integer;
  v_at timestamptz;
  stats record;
begin
  select * into strict old_pet from public.player_pets where profile_id=p;
  select lifespan_game_days into strict v_target from animal_kingdom.pet_lifetimes where pet_id=old_pet.id;
  if v_target not between 720 and 1080 then raise exception 'lifespan_outside_breed_range'; end if;
  if has_table_privilege('authenticated','animal_kingdom.pet_lifetimes','SELECT')
    or has_table_privilege('service_role','animal_kingdom.lifetime_control','UPDATE')
    or has_function_privilege('authenticated','animal_kingdom.memorialize_natural_lifespan(uuid)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.memorialize_natural_lifespan(uuid)','EXECUTE') then
    raise exception 'lifetime_privilege_leak';
  end if;
  set local role service_role;
  if animal_kingdom.memorialize_natural_lifespan(old_pet.id) then raise exception 'disabled_transition'; end if;
  reset role;
  update animal_kingdom.lifetime_control set enabled=true where singleton;
  set local role service_role;
  if animal_kingdom.memorialize_natural_lifespan(old_pet.id) then raise exception 'young_pet_memorialized'; end if;
  reset role;
  -- Force a mature fixture using the canonical calendar, never client input.
  update public.game_calendar_config set real_world_days_per_game_month=1 where is_active;
  update public.player_pets set birth_calendar_days_per_month=1,birth_game_day_index=0 where id=old_pet.id;
  insert into animal_kingdom.emergency_boarding(pet_id) values(old_pet.id);
  update public.game_calendar_config set real_world_days_per_game_month=2 where is_active;
  set local role service_role;
  if animal_kingdom.memorialize_natural_lifespan(old_pet.id) then raise exception 'calendar_mismatch_transition'; end if;
  reset role;
  update public.game_calendar_config set real_world_days_per_game_month=1 where is_active;
  set local role service_role;
  if not animal_kingdom.memorialize_natural_lifespan(old_pet.id) then raise exception 'natural_transition_missing'; end if;
  if animal_kingdom.memorialize_natural_lifespan(old_pet.id) then raise exception 'duplicate_memorial'; end if;
  reset role;
  select memorialized_at into strict v_at from public.player_pets where id=old_pet.id;
  if v_at is null or exists(select 1 from animal_kingdom.emergency_boarding where pet_id=old_pet.id and returned_at is null) then raise exception 'memorial_snapshot_incomplete'; end if;
  begin
    update public.player_pets set name='Changed' where id=old_pet.id;
    raise exception 'memorial_mutable';
  exception when raise_exception then
    if sqlerrm<>'pet_memorial_immutable' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  select * into strict stats from public.get_pet_life_stage(p) where pet_id=old_pet.id;
  if stats.life_stage<>'memorial' or stats.age_game_days<v_target then raise exception 'memorial_age_invalid'; end if;
  if exists(select 1 from public.get_pet_welfare(p)) or exists(select 1 from public.get_pet_health(p))
    or exists(select 1 from public.get_pet_care_status(p)) then raise exception 'memorial_has_live_care'; end if;
  begin
    perform public.perform_pet_basic_care(p,old_pet.id,'feed');
    raise exception 'memorial_care_allowed';
  exception when insufficient_privilege then null;
  end;
  perform public.reconcile_pet_boarding(p);
  reset role;
  set local role service_role;
  select * into strict stats from public.admit_offline_pet_boarding(null,100);
  if stats.admitted<>0 then raise exception 'memorial_boarded'; end if;
  reset role;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  set local role authenticated;
  new_pet:=public.adopt_pet(p,old_pet.breed_id,old_pet.adoption_name,old_pet.adoption_request_id);
  if new_pet.id is distinct from old_pet.id or new_pet.memorialized_at is distinct from v_at then raise exception 'original_adoption_retry_changed'; end if;
  new_pet:=public.adopt_pet(p,'hamster:syrian','Luna',gen_random_uuid());
  if new_pet.id=old_pet.id or new_pet.memorialized_at is not null then raise exception 'replacement_adoption_failed'; end if;
  reset role;
  if (select count(*) from public.player_pets where profile_id=p)<>2
    or (select count(*) from animal_kingdom.pet_lifetimes l join public.player_pets pp on pp.id=l.pet_id where pp.profile_id=p)<>2 then raise exception 'memorial_history_lost'; end if;
end $test$;
rollback;
