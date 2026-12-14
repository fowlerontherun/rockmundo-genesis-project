-- Full-schema fixture: validate emergency placement without enabling adoption.
begin;
do $$
declare
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  other_u uuid := 'a1100000-0000-4000-8000-000000000002';
  p uuid;
  v_pet uuid;
  state text;
begin
  select id into strict p from public.profiles where user_id=u and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid()) returning id into v_pet;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  perform public.reconcile_pet_boarding(p);
  perform public.reconcile_pet_boarding(p);
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_boarding' then raise exception 'boarding_missing'; end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'role','authenticated')::text,true);
  begin
    perform public.reconcile_pet_boarding(p);
    raise exception 'foreign_boarding_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if (select count(*) from animal_kingdom.emergency_boarding where pet_id=v_pet and returned_at is null) <> 1 then raise exception 'duplicate_or_missing_boarding'; end if;
  if not exists(select 1 from public.player_pets where id=v_pet and profile_id=p) then raise exception 'ownership_lost'; end if;
end $$;
rollback;
