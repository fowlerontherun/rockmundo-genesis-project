-- Isolated fixture: one adopted pet; prior harnesses rolled back.
begin;
do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  u uuid := '20000000-0000-0000-0000-000000000001';
  other_u uuid := '20000000-0000-0000-0000-000000000002';
  home uuid := '43000000-0000-0000-0000-000000000002';
  v_pet uuid;
  first_episode uuid;
  state text;
begin
  select id into strict v_pet from public.player_pets where profile_id=p;
  if has_function_privilege('anon','public.reconcile_pet_boarding(uuid)','EXECUTE')
    or has_table_privilege('authenticated','animal_kingdom.emergency_boarding','INSERT')
    or has_table_privilege('authenticated','animal_kingdom.emergency_boarding','UPDATE') then
    raise exception 'boarding_privilege_leak';
  end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  perform public.reconcile_pet_boarding(p);
  perform public.reconcile_pet_boarding(p);
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_boarding' then raise exception 'boarding_not_created'; end if;
  reset role;
  select id into strict first_episode from animal_kingdom.emergency_boarding where pet_id=v_pet and returned_at is null;
  if (select count(*) from animal_kingdom.emergency_boarding where pet_id=v_pet) <> 1 then raise exception 'duplicate_boarding'; end if;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  set local role authenticated;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'return_home_available' then raise exception 'return_not_available'; end if;
  perform public.reconcile_pet_boarding(p);
  perform public.reconcile_pet_boarding(p);
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'approved_home' then raise exception 'return_failed'; end if;
  reset role;
  if not exists(select 1 from animal_kingdom.emergency_boarding where id=first_episode and returned_at is not null) then raise exception 'missing_boarding_history'; end if;
  delete from public.player_properties where id=home;
  set local role authenticated;
  perform public.reconcile_pet_boarding(p);
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_boarding' then raise exception 'second_boarding_failed'; end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  begin
    perform public.reconcile_pet_boarding(p);
    raise exception 'foreign_boarding_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if (select count(*) from animal_kingdom.emergency_boarding where pet_id=v_pet) <> 2
    or (select count(*) from animal_kingdom.emergency_boarding where pet_id=v_pet and returned_at is null) <> 1 then
    raise exception 'boarding_episode_count_invalid';
  end if;
  if not exists(select 1 from public.player_pets where id=v_pet and profile_id=p) then raise exception 'ownership_lost'; end if;
end $$;
rollback;
