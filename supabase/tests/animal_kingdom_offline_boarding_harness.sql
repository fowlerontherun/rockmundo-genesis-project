-- Disposable fixture: existing pet plus an inactive character's companion.
begin;
do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  inactive_p uuid := '10000000-0000-0000-0000-000000000003';
  owner_u uuid := '20000000-0000-0000-0000-000000000001';
  home uuid := '43000000-0000-0000-0000-000000000002';
  inactive_pet uuid;
  result record;
begin
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(inactive_p,'hamster:syrian','Luna','Luna',gen_random_uuid()) returning id into inactive_pet;
  if has_function_privilege('anon','public.admit_offline_pet_boarding(uuid,integer)','EXECUTE')
     or has_function_privilege('authenticated','public.admit_offline_pet_boarding(uuid,integer)','EXECUTE')
     or has_function_privilege('authenticated','animal_kingdom.admit_offline_boarding_batch(uuid,integer)','EXECUTE') then
    raise exception 'offline_boarding_privilege_leak';
  end if;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  set local role service_role;
  select * into strict result from public.admit_offline_pet_boarding(null,1);
  if result.processed<>1 or result.admitted<>1 or result.next_after is distinct from p then raise exception 'first_page_failed'; end if;
  select * into strict result from public.admit_offline_pet_boarding(result.next_after,1);
  if result.processed<>1 or result.admitted<>1 or result.next_after is distinct from inactive_p then raise exception 'inactive_profile_skipped'; end if;
  select * into strict result from public.admit_offline_pet_boarding(result.next_after,1);
  if result.processed<>0 or result.next_after is not null then raise exception 'end_page_failed'; end if;
  select * into strict result from public.admit_offline_pet_boarding(null,100);
  if result.processed<>2 or result.admitted<>0 or result.next_after is not null then raise exception 'retry_not_idempotent'; end if;
  begin
    perform public.admit_offline_pet_boarding(null,101);
    raise exception 'unbounded_batch_allowed';
  exception when invalid_parameter_value then null;
  end;
  reset role;
  if not exists(select 1 from animal_kingdom.emergency_boarding where pet_id=inactive_pet and returned_at is null) then raise exception 'inactive_pet_not_boarded'; end if;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  set local role service_role;
  select * into strict result from public.admit_offline_pet_boarding(null,100);
  if result.admitted<>0 then raise exception 'duplicate_after_recovery'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',owner_u::text,true);
  set local role authenticated;
  if not exists(select 1 from public.get_pet_care_status(p) where care_status='return_home_available') then raise exception 'offline_job_auto_returned_pet'; end if;
  begin
    perform public.admit_offline_pet_boarding(null,10);
    raise exception 'client_can_run_worker';
  exception when insufficient_privilege then null;
  end;
  perform public.reconcile_pet_boarding(p);
  if not exists(select 1 from public.get_pet_care_status(p) where care_status='approved_home') then raise exception 'owner_return_failed'; end if;
  reset role;
  if (select count(*) from public.player_pets)<>2 then raise exception 'ownership_changed'; end if;
end $$;
rollback;
