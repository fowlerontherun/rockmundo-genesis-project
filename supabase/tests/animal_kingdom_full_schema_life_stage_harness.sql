-- Actual calendar implementation, not the standalone fixture.
begin;
do $test$
declare
  p uuid;
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  other_u uuid := 'a1100000-0000-4000-8000-000000000002';
  v_pet public.player_pets;
  g record;
  stats record;
begin
  select id into strict p from public.profiles where user_id=u and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid()) returning * into v_pet;
  select * into strict g from public.rockmundo_game_date_at(now());
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  select * into strict stats from public.get_pet_life_stage(p);
  if stats.pet_id is distinct from v_pet.id or not stats.calendar_aligned
    or stats.age_game_days is distinct from ((g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1-v_pet.birth_game_day_index)
    or stats.life_stage<>'young' or stats.lifespan_min_game_days<>720 or stats.lifespan_max_game_days<>1080 then
    raise exception 'canonical_life_stage_mismatch';
  end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'role','authenticated')::text,true);
  begin
    perform public.get_pet_life_stage(p);
    raise exception 'foreign_life_stage_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $test$;
rollback;
