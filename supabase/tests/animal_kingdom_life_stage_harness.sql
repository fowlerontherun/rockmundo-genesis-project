-- Disposable calendar and ownership fixture; all pet changes rolled back.
begin;
do $test$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  u uuid := '20000000-0000-0000-0000-000000000001';
  other_u uuid := '20000000-0000-0000-0000-000000000002';
  v_pet public.player_pets;
  v_adult uuid;
  v_senior uuid;
  stats record;
  today record;
  v_today integer;
begin
  select * into strict v_pet from public.player_pets where profile_id=p;
  select * into strict today from public.rockmundo_game_date_at(now());
  v_today:=(today.game_year-1)*360+(today.game_month-1)*30+today.game_day-1;
  if v_pet.birth_game_day_index is null or v_pet.birth_calendar_days_per_month<>10 then
    raise exception 'birth_anchor_not_initialized';
  end if;
  if has_function_privilege('anon','public.get_pet_life_stage(uuid)','EXECUTE')
    or has_table_privilege('authenticated','public.player_pets','UPDATE')
    or has_function_privilege('authenticated','animal_kingdom.initialize_pet_birth_anchor()','EXECUTE') then
    raise exception 'life_stage_privilege_leak';
  end if;
  -- Trusted fixture inserts only; never bypass the production adoption RPC.
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id,adopted_at)
    values(p,'hamster:syrian','Adult','Adult',gen_random_uuid(),now()-interval '30 days') returning id into v_adult;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id,adopted_at)
    values(p,'hamster:syrian','Senior','Senior',gen_random_uuid(),now()-interval '170 days') returning id into v_senior;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  select * into strict stats from public.get_pet_life_stage(p) where pet_id=v_pet.id;
  if stats.age_game_days is distinct from v_today-v_pet.birth_game_day_index
    or stats.life_stage<>'young' or not stats.calendar_aligned
    or stats.birthday_game_month not between 1 and 12 or stats.birthday_game_day not between 1 and 30
    or stats.lifespan_min_game_days<>720 or stats.lifespan_max_game_days<>1080 then
    raise exception 'young_life_stage_invalid';
  end if;
  select * into strict stats from public.get_pet_life_stage(p) where pet_id=v_adult;
  if stats.life_stage<>'adult' or stats.age_game_days<>150 then raise exception 'adult_stage_invalid'; end if;
  select * into strict stats from public.get_pet_life_stage(p) where pet_id=v_senior;
  if stats.life_stage<>'senior' or stats.age_game_days<>570 then raise exception 'senior_stage_invalid'; end if;
  perform public.rename_pet(p,v_pet.id,'Luna');
  select * into strict stats from public.get_pet_life_stage(p) where pet_id=v_pet.id;
  if stats.age_game_days is distinct from v_today-v_pet.birth_game_day_index then raise exception 'rename_reset_birth_anchor'; end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  begin
    perform public.get_pet_life_stage(p);
    raise exception 'foreign_life_stage_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  update public.game_calendar_config set real_world_days_per_game_month=11 where is_active;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  if exists(select 1 from public.get_pet_life_stage(p) where calendar_aligned or age_game_days is not null or life_stage<>'calendar_review_required') then
    raise exception 'calendar_change_not_blocked';
  end if;
  reset role;
  if (select count(*) from public.player_pets where profile_id=p)<>3 then raise exception 'age_projection_changed_ownership'; end if;
end $test$;
rollback;
