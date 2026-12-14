-- Full migrated schema; test without enabling adoption or installing cron.
begin;
do $$
declare
  p uuid;
  v_pet uuid;
  receipt jsonb;
begin
  select id into strict p from public.profiles where user_id='a1100000-0000-4000-8000-000000000001' and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid()) returning id into v_pet;
  if has_function_privilege('authenticated','animal_kingdom.run_boarding_tick()','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.run_boarding_tick()','EXECUTE')
    or has_table_privilege('service_role','animal_kingdom.boarding_scheduler_control','UPDATE') then
    raise exception 'scheduler_privilege_leak';
  end if;
  set local role service_role;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'reason' is distinct from 'disabled' then raise exception 'scheduler_enabled_by_default'; end if;
  reset role;
  if exists(select 1 from animal_kingdom.emergency_boarding) then raise exception 'disabled_scheduler_wrote'; end if;
  update animal_kingdom.boarding_scheduler_control set enabled=true where singleton;
  set local role service_role;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'admitted' is distinct from '1' then raise exception 'boarding_failed'; end if;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'admitted' is distinct from '0' then raise exception 'duplicate_boarding'; end if;
  reset role;
  if (select count(*) from animal_kingdom.emergency_boarding where pet_id=v_pet and returned_at is null)<>1 then raise exception 'boarding_count_invalid'; end if;
end $$;
rollback;
