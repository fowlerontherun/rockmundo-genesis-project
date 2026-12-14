-- Actual schema fixture: verify one maintenance job and independent default-off controls.
begin;
do $test$
declare
  p uuid;
  v_pet uuid;
  receipt jsonb;
begin
  select id into strict p from public.profiles where user_id='a1100000-0000-4000-8000-000000000001' and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid()) returning id into v_pet;
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'reason' is distinct from 'disabled' then raise exception 'master_switch_failed'; end if;
  reset role;
  update animal_kingdom.boarding_scheduler_control set enabled=true where singleton;
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'processed' is distinct from '1' or receipt->>'admitted' is distinct from '1' or receipt->>'memorialized' is distinct from '0' then raise exception 'maintenance_tick_failed'; end if;
  reset role;
  if exists(select 1 from public.player_pets where id=v_pet and memorialized_at is not null) then raise exception 'unexpected_memorial'; end if;
  if has_function_privilege('authenticated','animal_kingdom.run_boarding_tick()','EXECUTE')
    or has_function_privilege('service_role','animal_kingdom.process_pet_maintenance_batch(uuid,integer,boolean)','EXECUTE') then raise exception 'maintenance_privilege_leak'; end if;
end $test$;
rollback;
