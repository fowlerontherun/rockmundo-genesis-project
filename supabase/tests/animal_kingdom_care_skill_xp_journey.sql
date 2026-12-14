-- Full schema only; caller supplies rollback-only housing/profile fixtures.
do $xp$
declare
  p uuid:=current_setting('animal_kingdom.journey_profile')::uuid;
  u uuid:=current_setting('animal_kingdom.journey_user')::uuid;
  home uuid:=current_setting('animal_kingdom.journey_home')::uuid;
  pet public.player_pets;
  v_required integer;
  v_before integer;
  v_status jsonb;
begin
  update public.pet_breeds set adoption_enabled=true where id='hamster:syrian';
  insert into animal_kingdom.adoption_capacity(profile_id,capacity) values(p,1);
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  pet:=public.adopt_pet(p,'hamster:syrian','XP test',gen_random_uuid());
  if not public.perform_pet_basic_care(p,pet.id,'feed') then raise exception 'disabled_care_failed'; end if;
  v_status:=public.get_pet_care_skill_status(p);
  if v_status->>'rewards_enabled' is distinct from 'false' or jsonb_array_length(v_status->'skills')<>3 or exists(select 1 from jsonb_array_elements(v_status->'skills') a where a->>'status' is distinct from 'disabled') then raise exception 'disabled_skill_status_invalid'; end if;
  begin
    perform public.get_pet_care_skill_status(current_setting('animal_kingdom.journey_other_profile')::uuid);
    raise exception 'foreign_skill_status_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if exists(select 1 from public.skill_progress where profile_id=p and left(skill_slug::text,7)='animal_') then raise exception 'disabled_xp_awarded'; end if;
  if has_function_privilege('authenticated','animal_kingdom.award_care_skill_xp(uuid,uuid,text,timestamptz)','execute')
    or has_function_privilege('authenticated','animal_kingdom.award_one_care_skill(uuid,text,integer)','execute') then raise exception 'xp_helper_exposed'; end if;

  -- Activate only the three learning-by-doing definitions for this test.
  update public.skill_definitions set is_active=true,is_hidden=false
    where slug in ('animal_basic_care','animal_nutrition','animal_behaviour');
  update animal_kingdom.care_skill_control set enabled=true where singleton;
  update public.player_pets set last_fed_at=clock_timestamp()-interval '9 hours' where id=pet.id;
  v_required:=public.progression_skill_required_xp(1);
  if v_required<=20 then raise exception 'unexpected_skill_curve'; end if;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'feed') then raise exception 'xp_feed_failed'; end if;
  if public.perform_pet_basic_care(p,pet.id,'feed') then raise exception 'duplicate_feed_succeeded'; end if;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'xp_play_failed'; end if;
  if not public.perform_pet_basic_care(p,pet.id,'wellness_check') then raise exception 'xp_check_failed'; end if;
  v_status:=public.get_pet_care_skill_status(p);
  if v_status->>'rewards_enabled' is distinct from 'true' or not exists(select 1 from jsonb_array_elements(v_status->'skills') a where a->>'slug'='animal_basic_care' and a->>'status'='learning' and a->'progress'->>'xp'='20') or (select count(*) from jsonb_array_elements(v_status->'skills') a where a->>'status'='locked')<>2 then raise exception 'earned_skill_status_invalid'; end if;
  reset role;
  if not exists(select 1 from public.skill_progress where profile_id=p and skill_slug='animal_basic_care' and current_level=1 and current_xp=20)
    or exists(select 1 from public.skill_progress where profile_id=p and skill_slug in ('animal_nutrition','animal_behaviour')) then raise exception 'foundation_reward_or_prerequisite_invalid'; end if;
  if (select count(*) from animal_kingdom.care_skill_cooldowns where profile_id=p)<>3 then raise exception 'action_throttle_missing'; end if;

  -- A fresh/replacement pet must not bypass the character-wide feed throttle.
  update public.player_pets set last_fed_at=clock_timestamp()-interval '9 hours' where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'feed') then raise exception 'throttled_care_blocked'; end if;
  reset role;
  if not exists(select 1 from public.skill_progress where profile_id=p and skill_slug='animal_basic_care' and current_xp=20) then raise exception 'profile_throttle_failed'; end if;

  -- After level five and a new reward window, specialised skills can unlock.
  update public.skill_progress set current_level=5,current_xp=0,required_xp=public.progression_skill_required_xp(5)
    where profile_id=p and skill_slug='animal_basic_care';
  update animal_kingdom.care_skill_cooldowns set last_awarded_at=clock_timestamp()-interval '25 hours' where profile_id=p;
  update public.player_pets set last_fed_at=clock_timestamp()-interval '9 hours',last_played_at=clock_timestamp()-interval '5 hours' where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'feed') or not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'specialisation_care_failed'; end if;
  reset role;
  if not exists(select 1 from public.skill_progress where profile_id=p and skill_slug='animal_nutrition' and current_level=1 and current_xp=10)
    or not exists(select 1 from public.skill_progress where profile_id=p and skill_slug='animal_behaviour' and current_level=1 and current_xp=15) then raise exception 'specialisation_xp_invalid'; end if;
end $xp$;
