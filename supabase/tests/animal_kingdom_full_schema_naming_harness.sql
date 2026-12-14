-- Full-schema fixture only; manually seed one pet inside a rolled-back test.
-- Adoption remains disabled; this verifies ownership and retry semantics.
begin;
do $$
declare
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  other_u uuid := 'a1100000-0000-4000-8000-000000000002';
  p uuid;
  other_p uuid;
  req uuid := gen_random_uuid();
  pet_id uuid;
  renamed public.player_pets;
  retried public.player_pets;
begin
  select id into strict p from public.profiles where user_id=u and is_active and died_at is null and deleted_at is null;
  select id into strict other_p from public.profiles where user_id=other_u and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',req) returning id into pet_id;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  renamed := public.rename_pet(p,pet_id,'Ziggy');
  retried := public.adopt_pet(p,'hamster:syrian','Bowie',req);
  if renamed.name <> 'Ziggy' or retried.name <> 'Ziggy' or retried.id is distinct from pet_id or retried.adoption_name <> 'Bowie' then
    raise exception 'rename_retry_failed';
  end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'role','authenticated')::text,true);
  begin
    perform public.rename_pet(other_p,pet_id,'Stolen');
    raise exception 'foreign_rename_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;
rollback;
