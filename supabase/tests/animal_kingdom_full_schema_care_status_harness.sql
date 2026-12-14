-- Full schema fixture: missing housing must require care without deleting ownership.
begin;
do $$
declare
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  other_u uuid := 'a1100000-0000-4000-8000-000000000002';
  p uuid;
  state text;
begin
  select id into strict p from public.profiles where user_id=u and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid());
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  select care_status into strict state from public.get_pet_care_status(p);
  if state <> 'temporary_care_required' then raise exception 'missing_approval_not_detected'; end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'role','authenticated')::text,true);
  begin
    perform public.get_pet_care_status(p);
    raise exception 'foreign_care_status_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if (select count(*) from public.player_pets where profile_id=p) <> 1 then raise exception 'ownership_changed'; end if;
end $$;
rollback;
