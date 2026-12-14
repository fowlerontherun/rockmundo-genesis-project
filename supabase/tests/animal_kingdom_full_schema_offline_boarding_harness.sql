-- Full migrated schema: backend admission without a player session.
begin;
do $$
declare
  p uuid;
  v_pet uuid;
  result record;
begin
  select id into strict p from public.profiles where user_id='a1100000-0000-4000-8000-000000000001' and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid()) returning id into v_pet;
  if has_function_privilege('authenticated','public.admit_offline_pet_boarding(uuid,integer)','EXECUTE')
    or has_function_privilege('anon','public.admit_offline_pet_boarding(uuid,integer)','EXECUTE') then raise exception 'worker_privilege_leak'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  set local role service_role;
  select * into strict result from public.admit_offline_pet_boarding(null,50);
  if result.processed<>1 or result.admitted<>1 then raise exception 'offline_boarding_failed'; end if;
  select * into strict result from public.admit_offline_pet_boarding(null,50);
  if result.admitted<>0 then raise exception 'offline_boarding_duplicate'; end if;
  reset role;
  if (select count(*) from animal_kingdom.emergency_boarding where pet_id=v_pet and returned_at is null)<>1 then raise exception 'incorrect_boarding_count'; end if;
end $$;
rollback;
