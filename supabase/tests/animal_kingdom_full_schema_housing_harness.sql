-- Full migrated Supabase schema, after the ownership and housing candidates.
-- Uses the disposable signup fixture; never creates a second housing schema.
begin;
do $$
declare
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  p uuid;
  req uuid := gen_random_uuid();
begin
  select id into strict p from public.profiles
    where user_id=u and is_active and died_at is null and deleted_at is null;
  if exists(select 1 from animal_kingdom.housing_approvals)
     or exists(select 1 from animal_kingdom.adoption_capacity)
     or exists(select 1 from public.pet_breeds where adoption_enabled)
     or exists(select 1 from public.player_pets) then
    raise exception 'unsafe_initial_pet_state';
  end if;
  if animal_kingdom.has_approved_housing(p) then
    raise exception 'unapproved_housing_allowed';
  end if;
  if has_table_privilege('authenticated','animal_kingdom.housing_approvals','INSERT')
     or has_table_privilege('authenticated','animal_kingdom.housing_approvals','UPDATE')
     or has_table_privilege('authenticated','animal_kingdom.housing_approvals','DELETE')
     or has_function_privilege('authenticated','animal_kingdom.has_approved_housing(uuid)','EXECUTE')
     or has_function_privilege('anon','public.adopt_pet(uuid,text,text,uuid)','EXECUTE') then
    raise exception 'housing_privilege_leak';
  end if;
  -- Only enable the pilot and capacity for this rollback-only test.
  update public.pet_breeds set adoption_enabled=true where id='hamster:syrian';
  insert into animal_kingdom.adoption_capacity(profile_id,capacity) values(p,1);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  begin
    perform public.adopt_pet(p,'hamster:syrian','Test hamster',req);
    raise exception 'adoption_without_housing_allowed';
  exception when raise_exception then
    if sqlerrm <> 'pet_housing_not_approved' then raise; end if;
  end;
  reset role;
  if exists(select 1 from public.player_pets where profile_id=p) then
    raise exception 'failed_adoption_left_pet';
  end if;
end $$;
rollback;
