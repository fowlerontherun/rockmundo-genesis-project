-- Disposable fixture; use the existing pet plus two protected companions.
begin;
do $test$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  other_p uuid := '10000000-0000-0000-0000-000000000002';
  inactive_p uuid := '10000000-0000-0000-0000-000000000003';
  old_pet uuid;
  young_pet uuid;
  mismatched_pet uuid;
  receipt jsonb;
  batch record;
begin
  select id into strict old_pet from public.player_pets where profile_id=p;
  update public.game_calendar_config set real_world_days_per_game_month=1 where is_active;
  update public.player_pets set birth_game_day_index=0,birth_calendar_days_per_month=1 where id=old_pet;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(other_p,'hamster:syrian','Young','Young',gen_random_uuid()) returning id into young_pet;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(inactive_p,'hamster:syrian','Mismatch','Mismatch',gen_random_uuid()) returning id into mismatched_pet;
  update public.player_pets set birth_game_day_index=0,birth_calendar_days_per_month=2 where id=mismatched_pet;
  if has_function_privilege('authenticated','animal_kingdom.run_boarding_tick()','EXECUTE')
    or has_function_privilege('service_role','animal_kingdom.process_pet_maintenance_batch(uuid,integer,boolean)','EXECUTE')
    or has_table_privilege('service_role','animal_kingdom.boarding_scheduler_control','UPDATE') then
    raise exception 'maintenance_privilege_leak';
  end if;
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'reason' is distinct from 'disabled' then raise exception 'master_switch_failed'; end if;
  reset role;
  update animal_kingdom.boarding_scheduler_control set enabled=true where singleton;
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'processed' is distinct from '3' or receipt->>'admitted' is distinct from '3' or receipt->>'memorialized' is distinct from '0' then
    raise exception 'boarding_only_tick_failed';
  end if;
  reset role;
  if exists(select 1 from public.player_pets where memorialized_at is not null) then raise exception 'disabled_lifetime_transition'; end if;
  update animal_kingdom.lifetime_control set enabled=true where singleton;
  set local role service_role;
  select * into strict batch from public.admit_offline_pet_boarding(null,100);
  if batch.processed<>3 or batch.admitted<>0 then raise exception 'legacy_boarding_contract_changed'; end if;
  reset role;
  if exists(select 1 from public.player_pets where memorialized_at is not null) then raise exception 'boarding_rpc_triggered_lifetime'; end if;
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'memorialized' is distinct from '1' or receipt->>'admitted' is distinct from '0' then raise exception 'lifetime_tick_failed'; end if;
  reset role;
  if not exists(select 1 from public.player_pets where id=old_pet and memorialized_at is not null)
    or exists(select 1 from public.player_pets where id in (young_pet,mismatched_pet) and memorialized_at is not null)
    or exists(select 1 from animal_kingdom.emergency_boarding where pet_id=old_pet and returned_at is null) then raise exception 'lifetime_protection_failed'; end if;
  if not exists(select 1 from animal_kingdom.boarding_scheduler_control where singleton and last_memorialized=1) then raise exception 'missing_lifetime_counter'; end if;
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'processed' is distinct from '2' or receipt->>'memorialized' is distinct from '0' or receipt->>'admitted' is distinct from '0' then raise exception 'repeat_tick_failed'; end if;
  reset role;
  update animal_kingdom.boarding_scheduler_control set enabled=false where singleton;
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'reason' is distinct from 'disabled' then raise exception 'master_stop_failed'; end if;
  reset role;
end $test$;
rollback;
