-- Isolated PostgreSQL fixture; one existing pet from the capacity race.
begin;
do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  u uuid := '20000000-0000-0000-0000-000000000001';
  other_p uuid := '10000000-0000-0000-0000-000000000002';
  other_u uuid := '20000000-0000-0000-0000-000000000002';
  property_id uuid := '43000000-0000-0000-0000-000000000002';
  pet_id uuid;
  state text;
begin
  select id into strict pet_id from public.player_pets where profile_id=p;
  if has_function_privilege('anon','public.get_pet_care_status(uuid)','EXECUTE')
     or has_function_privilege('anon','animal_kingdom.pet_care_status(uuid)','EXECUTE') then
    raise exception 'anonymous_care_access';
  end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_care_required' then raise exception 'missing_approval_not_detected'; end if;
  reset role;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,property_id);
  set local role authenticated;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'approved_home' then raise exception 'approved_home_not_detected'; end if;
  reset role;
  update public.player_properties pp set is_rented_out=true where pp.id=property_id;
  set local role authenticated;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_care_required' then raise exception 'housing_loss_not_detected'; end if;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_care_required' then raise exception 'unstable_care_state'; end if;
  reset role;
  update public.player_properties pp set is_rented_out=false where pp.id=property_id;
  set local role authenticated;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'approved_home' then raise exception 'housing_recovery_not_detected'; end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  if exists(select 1 from public.get_pet_care_status(other_p)) then raise exception 'foreign_pet_leak'; end if;
  begin
    perform public.get_pet_care_status(p);
    raise exception 'foreign_profile_care_access';
  exception when insufficient_privilege then null;
  end;
  reset role;
  delete from public.player_properties pp where pp.id=property_id;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_care_required' then raise exception 'deleted_home_not_detected'; end if;
  reset role;
  if (select count(*) from public.player_pets where id=pet_id and profile_id=p) <> 1 then
    raise exception 'housing_loss_removed_pet';
  end if;
end $$;
rollback;
