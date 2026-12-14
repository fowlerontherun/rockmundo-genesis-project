-- Verify lifetime creation and disabled transition on real schema.
begin;
do $test$
declare
  p uuid;
  v_pet public.player_pets;
  v_limit integer;
begin
  select id into strict p from public.profiles where user_id='a1100000-0000-4000-8000-000000000001' and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid()) returning * into v_pet;
  select lifespan_game_days into strict v_limit from animal_kingdom.pet_lifetimes where pet_id=v_pet.id;
  if v_limit not between 720 and 1080 then raise exception 'invalid_lifespan'; end if;
  if has_function_privilege('authenticated','animal_kingdom.memorialize_natural_lifespan(uuid)','EXECUTE')
    or has_table_privilege('authenticated','animal_kingdom.pet_lifetimes','SELECT') then raise exception 'lifetime_privilege_leak'; end if;
  set local role service_role;
  if animal_kingdom.memorialize_natural_lifespan(v_pet.id) then raise exception 'disabled_transition'; end if;
  reset role;
  if (select memorialized_at from public.player_pets where id=v_pet.id) is not null then raise exception 'unexpected_memorial'; end if;
end $test$;
rollback;
