-- Disposable standalone fixture; one adopted pet already exists.
begin;
do $$
declare
  receipt jsonb;
  p uuid := '10000000-0000-0000-0000-000000000001';
  v_pet uuid;
begin
  select id into strict v_pet from public.player_pets where profile_id=p;
  if has_function_privilege('authenticated','animal_kingdom.run_boarding_tick()','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.run_boarding_tick()','EXECUTE')
    or has_table_privilege('service_role','animal_kingdom.boarding_scheduler_control','UPDATE')
    or has_table_privilege('authenticated','animal_kingdom.boarding_scheduler_control','SELECT') then
    raise exception 'scheduler_privilege_leak';
  end if;
  set local role service_role;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'reason' is distinct from 'disabled' then raise exception 'scheduler_not_disabled'; end if;
  reset role;
  if exists(select 1 from animal_kingdom.emergency_boarding) then raise exception 'disabled_scheduler_wrote'; end if;
  update animal_kingdom.boarding_scheduler_control set enabled=true,next_after='ffffffff-ffff-ffff-ffff-ffffffffffff' where singleton;
  set local role service_role;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'processed' is distinct from '0' or receipt->>'sweep_complete' is distinct from 'true' then raise exception 'cursor_end_failed'; end if;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'processed' is distinct from '1' or receipt->>'admitted' is distinct from '1' then raise exception 'next_sweep_failed'; end if;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'admitted' is distinct from '0' then raise exception 'duplicate_admission'; end if;
  reset role;
  if (select count(*) from animal_kingdom.emergency_boarding where pet_id=v_pet and returned_at is null)<>1 then raise exception 'invalid_boarding_count'; end if;
  if not exists(select 1 from animal_kingdom.boarding_scheduler_control where singleton and next_after is null and last_tick_at is not null and last_processed=1 and last_admitted=0) then raise exception 'scheduler_receipt_missing'; end if;
  update animal_kingdom.boarding_scheduler_control set enabled=false where singleton;
  set local role service_role;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'reason' is distinct from 'disabled' then raise exception 'stop_failed'; end if;
  reset role;
end $$;
-- Exercise a real page boundary: the original pet plus 100 new companions.
do $pagination$
declare
  receipt jsonb;
begin
  insert into public.profiles(id,user_id,is_active)
    select ('50000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,gen_random_uuid(),false
    from generate_series(1,100) i;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    select id,'hamster:syrian','Test','Test',gen_random_uuid()
    from public.profiles where id between '50000000-0000-0000-0000-000000000001' and '50000000-0000-0000-0000-000000000100';
  update animal_kingdom.boarding_scheduler_control set enabled=true,next_after=null where singleton;
  set local role service_role;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'processed' is distinct from '100' or receipt->>'admitted' is distinct from '99' or receipt->>'sweep_complete' is distinct from 'false' then raise exception 'first_real_page_failed'; end if;
  receipt := animal_kingdom.run_boarding_tick();
  if receipt->>'processed' is distinct from '1' or receipt->>'admitted' is distinct from '1' or receipt->>'sweep_complete' is distinct from 'true' then raise exception 'second_real_page_failed'; end if;
  reset role;
  if (select count(*) from animal_kingdom.emergency_boarding where returned_at is null)<>101 then raise exception 'pagination_missed_pet'; end if;
end $pagination$;
rollback;
