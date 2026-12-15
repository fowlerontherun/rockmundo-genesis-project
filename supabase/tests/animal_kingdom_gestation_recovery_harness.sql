begin;
do $test$
declare
  p uuid;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  v_id uuid;
  v_rate numeric;
  v_today integer;
  g record;
begin
  if has_table_privilege('authenticated','animal_kingdom.pet_pregnancies','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.pet_pregnancies','INSERT')
    or has_function_privilege('authenticated','animal_kingdom.pet_recovery_blockers(uuid)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.gestation_stage_v1(integer,numeric,numeric,integer,integer,integer,integer)','EXECUTE') then
    raise exception 'gestation_privilege_leak';
  end if;
  if animal_kingdom.gestation_stage_v1(117,10,10,100,118,null,null)<>'gestating'
    or animal_kingdom.gestation_stage_v1(118,10,10,100,118,null,null)<>'birth_review_required'
    or animal_kingdom.gestation_stage_v1(500,10,10,100,118,null,null)<>'birth_review_required'
    or animal_kingdom.gestation_stage_v1(207,10,10,100,118,118,208)<>'recovering'
    or animal_kingdom.gestation_stage_v1(208,10,10,100,118,118,208)<>'recovery_complete'
    or animal_kingdom.gestation_stage_v1(208,20,10,100,118,118,208)<>'calendar_review_required'
    or animal_kingdom.gestation_stage_v1(99,10,10,100,118,null,null)<>'calendar_review_required'
    or animal_kingdom.gestation_stage_v1(120,10,10,100,118,117,207)<>'calendar_review_required'
    or animal_kingdom.gestation_stage_v1(null,10,10,100,118,null,null)<>'calendar_review_required' then
    raise exception 'gestation_boundary_invalid';
  end if;
  select id into strict p from public.profiles where is_active and died_at is null and deleted_at is null order by id limit 1;
  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(a,p,'hamster:syrian','Lifecycle A','Lifecycle A',gen_random_uuid()),
          (b,p,'hamster:syrian','Lifecycle B','Lifecycle B',gen_random_uuid());
  select real_world_days_per_game_month::numeric into strict v_rate from public.game_calendar_config where is_active;
  select * into strict g from public.rockmundo_game_date_at(now());
  v_today:=(g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1;
  if animal_kingdom.pet_recovery_blockers(a) is distinct from array[]::text[] then raise exception 'unexpected_recovery_history'; end if;
  -- Synthetic lifecycle record only, not an authorized breeding transaction.
  insert into animal_kingdom.pet_pregnancies(invitation_id,mother_pet_id,father_pet_id,owner_profile_id,breed_id,calendar_days_per_month,
    started_game_day,gestation_game_days,recovery_game_days,expected_offspring)
    values(gen_random_uuid(),a,b,p,'hamster:syrian',v_rate,v_today,18,90,4) returning id into v_id;
  if not animal_kingdom.pet_recovery_blockers(a) @> array['pregnancy_unresolved'] then raise exception 'active_gestation_not_blocked'; end if;
  begin
    insert into animal_kingdom.pet_pregnancies(invitation_id,mother_pet_id,father_pet_id,owner_profile_id,breed_id,calendar_days_per_month,
      started_game_day,gestation_game_days,recovery_game_days,expected_offspring)
      values(gen_random_uuid(),a,b,p,'hamster:syrian',v_rate,v_today,18,90,4);
    raise exception 'duplicate_active_gestation';
  exception when unique_violation then null;
  end;
  update animal_kingdom.pet_pregnancies set calendar_days_per_month=v_rate+1 where id=v_id;
  if not animal_kingdom.pet_recovery_blockers(a) @> array['calendar_review_required'] then raise exception 'changed_calendar_not_blocked'; end if;
  if not animal_kingdom.breeding_pair_blockers(a,b) @> array['breeding_release_locked'] then raise exception 'lifecycle_granted_breeding'; end if;
end $test$;
rollback;
