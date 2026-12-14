-- Full schema fixture: offline floor and authorization, no adoption activation.
begin;
do $$
declare
  p uuid;
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  other_u uuid := 'a1100000-0000-4000-8000-000000000002';
  v_pet uuid;
  stats record;
begin
  select id into strict p from public.profiles where user_id=u and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id,adopted_at)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid(),now()-interval '100 days') returning id into v_pet;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  select * into strict stats from public.get_pet_welfare(p);
  if stats.nutrition<>60 or stats.happiness<>50 or stats.bond<>0 then raise exception 'offline_floor_failed'; end if;
  begin
    perform public.perform_pet_basic_care(p,v_pet,'feed');
    raise exception 'care_without_home_allowed';
  exception when raise_exception then
    if sqlerrm<>'pet_care_requires_home' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'role','authenticated')::text,true);
  if exists(select 1 from public.get_pet_welfare(p)) then raise exception 'foreign_welfare_read'; end if;
  begin
    perform public.perform_pet_basic_care(p,v_pet,'play');
    raise exception 'foreign_care_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;
rollback;
