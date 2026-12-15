-- Full schema only. Wrapper provides disposable housing/profile fixtures.
do $training$
declare
  p uuid:=current_setting('animal_kingdom.journey_profile')::uuid;
  u uuid:=current_setting('animal_kingdom.journey_user')::uuid;
  home uuid:=current_setting('animal_kingdom.journey_home')::uuid;
  pet public.player_pets;
  progress animal_kingdom.pet_enrichment_progress;
  v_trait text;
  v_expected_bond integer;
  v_expected_confidence integer;
  v_expected_energy integer;
  v_welfare record;
  v_health record;
  v_status record;
begin
  update public.pet_breeds set adoption_enabled=true where id='hamster:syrian';
  insert into animal_kingdom.adoption_capacity(profile_id,capacity) values(p,1);
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  pet:=public.adopt_pet(p,'hamster:syrian','Enrichment test',gen_random_uuid());
  if not public.perform_pet_basic_care(p,pet.id,'feed') then raise exception 'training_feed_failed'; end if;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'disabled_training_play_failed'; end if;
  select * into strict v_status from public.get_pet_enrichment_status(p);
  if v_status.enabled or v_status.confidence<>0 or v_status.sessions<>0 or v_status.last_session_at is not null then raise exception 'disabled_training_status_invalid'; end if;
  begin
    perform public.get_pet_enrichment_status(current_setting('animal_kingdom.journey_other_profile')::uuid);
    raise exception 'foreign_training_status_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if exists(select 1 from animal_kingdom.pet_enrichment_progress where pet_id=pet.id) then raise exception 'disabled_training_recorded'; end if;
  if has_function_privilege('authenticated','animal_kingdom.record_enrichment_training(uuid,uuid,timestamptz)','execute') then raise exception 'training_helper_exposed'; end if;
  update animal_kingdom.enrichment_training_control set enabled=true where singleton;
  update public.player_pets set last_played_at=clock_timestamp()-interval '5 hours',last_fed_at=clock_timestamp()-interval '13 hours' where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'ordinary_play_blocked'; end if;
  reset role;
  if exists(select 1 from animal_kingdom.pet_enrichment_progress where pet_id=pet.id) then raise exception 'unfed_training_recorded'; end if;
  update public.player_pets set last_played_at=clock_timestamp()-interval '5 hours',last_fed_at=clock_timestamp()-interval '1 hour',bond=0 where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'training_play_failed'; end if;
  if public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'duplicate_training_play_succeeded'; end if;
  select * into strict v_status from public.get_pet_enrichment_status(p);
  if not v_status.enabled or v_status.confidence<>2 or v_status.sessions<>1 or v_status.next_progress_at is distinct from v_status.last_session_at+interval '4 hours' then raise exception 'confirmed_training_status_invalid'; end if;
  reset role;
  select * into strict progress from animal_kingdom.pet_enrichment_progress where pet_id=pet.id;
  if progress.confidence<>2 or progress.sessions<>1 then raise exception 'initial_training_progress_invalid'; end if;
  -- Independent training cooldown also prevents an accidental duplicated play timestamp path.
  update public.player_pets set last_played_at=clock_timestamp()-interval '5 hours' where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'throttled_training_play_failed'; end if;
  reset role;
  if not exists(select 1 from animal_kingdom.pet_enrichment_progress where pet_id=pet.id and confidence=2 and sessions=1) then raise exception 'training_throttle_failed'; end if;
  -- Strong bonds improve gains, with no progression above 100.
  update animal_kingdom.pet_enrichment_progress set confidence=97,last_session_at=clock_timestamp()-interval '5 hours' where pet_id=pet.id;
  update public.player_pets set last_played_at=clock_timestamp()-interval '5 hours',bond=60 where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'strong_bond_play_failed'; end if;
  reset role;
  if not exists(select 1 from animal_kingdom.pet_enrichment_progress where pet_id=pet.id and confidence=100 and sessions=2) then raise exception 'training_cap_invalid'; end if;
  update animal_kingdom.pet_enrichment_progress set last_session_at=clock_timestamp()-interval '5 hours' where pet_id=pet.id;
  update public.player_pets set last_played_at=clock_timestamp()-interval '5 hours' where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'mastered_play_blocked'; end if;
  reset role;
  if not exists(select 1 from animal_kingdom.pet_enrichment_progress where pet_id=pet.id and confidence=100 and sessions=2) then raise exception 'mastered_training_changed'; end if;
  if exists(select 1 from public.skill_progress where profile_id=p and left(skill_slug::text,7)='animal_') then raise exception 'unexpected_training_xp'; end if;
  -- Personality mechanics are independently disabled during the baseline test.
  if animal_kingdom.personality_bonus(pet.id,'confidence',100)<>0
    or animal_kingdom.personality_bonus(pet.id,'bond',100)<>0 then raise exception 'disabled_personality_bonus'; end if;
  if has_function_privilege('authenticated','animal_kingdom.personality_bonus(uuid,text,integer)','execute')
    or has_function_privilege('authenticated','animal_kingdom.personality_bonus_v1(text,text,integer)','execute') then raise exception 'personality_bonus_exposed'; end if;
  if exists(select 1 from unnest(array['playful','curious','shy','affectionate','independent','energetic','calm']) t(trait)
    cross join unnest(array['confidence','bond']) k(kind) cross join generate_series(0,100) b(bond)
    where animal_kingdom.personality_bonus_v1(t.trait,k.kind,b.bond) not between 0 and 1) then raise exception 'personality_bonus_out_of_bounds'; end if;
  if animal_kingdom.personality_bonus_v1('curious','confidence',0)<>1
    or animal_kingdom.personality_bonus_v1('shy','confidence',74)<>0
    or animal_kingdom.personality_bonus_v1('shy','confidence',75)<>1
    or animal_kingdom.personality_bonus_v1('affectionate','bond',0)<>1
    or animal_kingdom.personality_bonus_v1('unknown','bond',100)<>0 then raise exception 'personality_bonus_mapping_invalid'; end if;
  update animal_kingdom.personality_effect_control set enabled=true where singleton;
  select trait into strict v_trait from public.pet_personalities where pet_id=pet.id;
  v_expected_bond:=82+case when v_trait='affectionate' then 1 else 0 end;
  v_expected_confidence:=43+case when v_trait in ('curious','shy') then 1 else 0 end;
  update public.player_pets set bond=80,last_played_at=clock_timestamp()-interval '5 hours',last_fed_at=clock_timestamp()-interval '1 hour' where id=pet.id;
  update animal_kingdom.pet_enrichment_progress set confidence=40,last_session_at=clock_timestamp()-interval '5 hours' where pet_id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'personality_play_failed'; end if;
  if public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'personality_cooldown_bypassed'; end if;
  reset role;
  if not exists(select 1 from public.player_pets where id=pet.id and bond=v_expected_bond and energy_after_play=80+case when v_trait='calm' then 2 else 0 end)
    or not exists(select 1 from animal_kingdom.pet_enrichment_progress where pet_id=pet.id and confidence=v_expected_confidence) then raise exception 'actual_personality_effect_invalid'; end if;

  -- Read and write paths share the same positive-only welfare modifiers.
  if animal_kingdom.personality_welfare_bonus_v1('playful','happiness')<>2
    or animal_kingdom.personality_welfare_bonus_v1('independent','happiness_decay')<>1
    or animal_kingdom.personality_welfare_bonus_v1('energetic','energy_recovery')<>2
    or animal_kingdom.personality_welfare_bonus_v1('calm','play_cost')<>2
    or animal_kingdom.personality_welfare_bonus_v1('unknown','play_cost')<>0 then raise exception 'welfare_trait_mapping_invalid'; end if;
  if exists(select 1 from unnest(array['playful','curious','shy','affectionate','independent','energetic','calm']) t(trait)
    cross join unnest(array['happiness','happiness_decay','energy_recovery','play_cost']) k(kind)
    where animal_kingdom.personality_welfare_bonus_v1(t.trait,k.kind) not between 0 and 2) then raise exception 'welfare_trait_bounds_invalid'; end if;
  update public.player_pets set energy_after_play=50,last_played_at=now()-interval '2 hours',last_fed_at=now() where id=pet.id;
  v_expected_energy:=70+case when v_trait='energetic' then 4 else 0 end;
  set local role authenticated;
  select * into strict v_welfare from public.get_pet_welfare(p);
  select * into strict v_health from public.get_pet_health(p);
  if v_welfare.happiness<>96+case when v_trait in ('playful','independent') then 2 else 0 end
    or v_welfare.nutrition<>100 or v_welfare.play_ready or v_health.energy<>v_expected_energy
    or v_health.health<>100 then raise exception 'welfare_trait_read_invalid'; end if;
  reset role;
  update animal_kingdom.personality_effect_control set enabled=false where singleton;
  set local role authenticated;
  select * into strict v_welfare from public.get_pet_welfare(p);
  select * into strict v_health from public.get_pet_health(p);
  if v_welfare.happiness<>96 or v_health.energy<>70 then raise exception 'disabled_welfare_trait_invalid'; end if;
  reset role;
end $training$;
