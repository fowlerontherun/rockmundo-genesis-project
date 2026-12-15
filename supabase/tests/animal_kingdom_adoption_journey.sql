-- Shared rollback-only player journey. Run only through the isolated/full-schema wrappers.
do $journey$
declare
  p uuid := current_setting('animal_kingdom.journey_profile')::uuid;
  u uuid := current_setting('animal_kingdom.journey_user')::uuid;
  home uuid := current_setting('animal_kingdom.journey_home')::uuid;
  other_p uuid := current_setting('animal_kingdom.journey_other_profile')::uuid;
  other_u uuid := current_setting('animal_kingdom.journey_other_user')::uuid;
  req uuid := gen_random_uuid();
  pet public.player_pets;
  retried public.player_pets;
  stats record;
  receipt jsonb;
  v_variant text;
  v_trait text;
  v_genome jsonb;
  v_catalog uuid;
  v_benefit jsonb;
begin
  if exists(select 1 from public.player_pets where profile_id=p)
    or exists(select 1 from animal_kingdom.housing_approvals where profile_id=p)
    or exists(select 1 from animal_kingdom.adoption_capacity where profile_id=p) then
    raise exception 'journey_fixture_not_fresh';
  end if;
  -- Test only; production eligibility is never enabled by this harness.
  update public.pet_breeds set adoption_enabled=true where id='hamster:syrian';
  insert into animal_kingdom.adoption_capacity(profile_id,capacity) values(p,1);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  begin
    perform public.adopt_pet(p,'hamster:syrian','Bowie',req);
    raise exception 'unapproved_adoption_succeeded';
  exception when raise_exception then
    if sqlerrm<>'pet_housing_not_approved' then raise; end if;
  end;
  reset role;
  if not animal_kingdom.offspring_space_blockers(p,'hamster:syrian',3) @> array['ordinary_housing_unavailable','breeding_release_locked'] then raise exception 'breeding_space_without_home'; end if;
  if has_function_privilege('authenticated','animal_kingdom.offspring_space_blockers(uuid,text,integer)','execute')
    or has_table_privilege('authenticated','animal_kingdom.breeding_housing_approvals','INSERT')
    or has_table_privilege('authenticated','animal_kingdom.breeding_housing_approvals','SELECT') then raise exception 'breeding_housing_privilege_leak'; end if;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  if not animal_kingdom.offspring_space_blockers(p,'hamster:syrian',3) @> array['breeding_housing_review_required'] then raise exception 'ordinary_home_granted_breeding_review'; end if;
  insert into animal_kingdom.breeding_housing_approvals(profile_id,property_id,breed_id,separate_enclosures)
    values(p,home,'hamster:syrian',4);
  if not animal_kingdom.offspring_space_blockers(p,'hamster:syrian',3) @> array['nursery_review_required'] then raise exception 'nursery_review_bypassed'; end if;
  update animal_kingdom.breeding_housing_approvals set nursery_approved=true where profile_id=p;
  if animal_kingdom.offspring_space_blockers(p,'hamster:syrian',3) is distinct from array['breeding_release_locked','offspring_reservation_not_implemented'] then raise exception 'reviewed_space_invalid'; end if;
  if not animal_kingdom.offspring_space_blockers(p,'hamster:syrian',0) @> array['invalid_offspring_slot_count']
    or not animal_kingdom.offspring_space_blockers(p,'dog:labrador',1) @> array['breed_housing_unverified'] then raise exception 'invalid_space_request_accepted'; end if;

  set local role authenticated;
  pet:=public.adopt_pet(p,'hamster:syrian','Bowie',req);
  if pet.id is null or pet.profile_id is distinct from p or pet.birth_game_day_index is null then
    raise exception 'adoption_identity_missing';
  end if;
  if (select count(*) from public.player_pets where profile_id=p)<>1 then raise exception 'pet_not_visible'; end if;
  select variant_id into strict v_variant from public.pet_appearances where pet_id=pet.id;
  select trait into strict v_trait from public.pet_personalities where pet_id=pet.id;
  perform public.rename_pet(p,pet.id,'Ziggy');
  retried:=public.adopt_pet(p,'hamster:syrian','Bowie',req);
  if retried.id is distinct from pet.id or retried.name is distinct from 'Ziggy' then raise exception 'adoption_retry_lost_rename'; end if;
  begin
    perform public.adopt_pet(p,'hamster:syrian','Another',gen_random_uuid());
    raise exception 'capacity_exceeded';
  exception when raise_exception then
    if sqlerrm<>'pet_capacity_reached' then raise; end if;
  end;
  reset role;
  if not animal_kingdom.offspring_space_blockers(p,'hamster:syrian',4) @> array['insufficient_separate_enclosures']
    or animal_kingdom.offspring_space_blockers(p,'hamster:syrian',3) && array['insufficient_separate_enclosures']
    or (select capacity from animal_kingdom.adoption_capacity where profile_id=p)<>1 then raise exception 'breeding_space_adoption_capacity_invalid'; end if;
  set local role authenticated;
  select * into strict stats from public.get_pet_life_stage(p);
  if stats.pet_id is distinct from pet.id or stats.life_stage is distinct from 'young' then raise exception 'new_pet_age_invalid'; end if;
  select * into strict stats from public.get_pet_care_status(p);
  if stats.care_status is distinct from 'approved_home' then raise exception 'new_pet_housing_invalid'; end if;
  if not public.perform_pet_basic_care(p,pet.id,'feed') or not public.perform_pet_basic_care(p,pet.id,'play')
    or not public.perform_pet_basic_care(p,pet.id,'wellness_check') then raise exception 'initial_care_failed'; end if;
  if public.perform_pet_basic_care(p,pet.id,'feed') or public.perform_pet_basic_care(p,pet.id,'play')
    or public.perform_pet_basic_care(p,pet.id,'wellness_check') then raise exception 'care_cooldowns_failed'; end if;
  select * into strict stats from public.get_pet_welfare(p);
  if stats.bond<>2 or stats.nutrition<>100 or stats.happiness<>100 then raise exception 'initial_welfare_failed'; end if;
  select * into strict stats from public.get_pet_health(p);
  if stats.energy<>80 or stats.health<>100 or stats.last_wellness_check_at is null then raise exception 'initial_health_failed'; end if;
  if (select variant_id from public.pet_appearances where pet_id=pet.id) is distinct from v_variant then raise exception 'appearance_changed_on_care_or_retry'; end if;
  if (select trait from public.pet_personalities where pet_id=pet.id) is distinct from v_trait then raise exception 'personality_changed_on_care_or_retry'; end if;
  v_benefit:=public.get_pet_companion_benefit_status(p);
  if v_benefit->>'status' is distinct from 'disabled' or v_benefit->'last_reward' is distinct from 'null'::jsonb then raise exception 'disabled_status_invalid'; end if;
  -- A different authenticated character cannot read or mutate the companion.
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'role','authenticated')::text,true);
  if exists(select 1 from public.player_pets where id=pet.id) then raise exception 'foreign_pet_visible'; end if;
  if exists(select 1 from public.pet_appearances where pet_id=pet.id) then raise exception 'foreign_appearance_visible'; end if;
  if exists(select 1 from public.pet_personalities where pet_id=pet.id) then raise exception 'foreign_personality_visible'; end if;
  begin
    perform public.get_pet_companion_benefit_status(p);
    raise exception 'foreign_benefit_status_visible';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.rename_pet(other_p,pet.id,'Stolen');
    raise exception 'foreign_rename_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  select to_jsonb(g) into strict v_genome from animal_kingdom.pet_genomes g where pet_id=pet.id;
  if (select animal_kingdom.genome_coat_v1(pigment_a,pigment_b,band_a,band_b) from animal_kingdom.pet_genomes where pet_id=pet.id) is distinct from v_variant
    or v_genome->>'origin' is distinct from 'founder' then raise exception 'new_pet_founder_genome_invalid'; end if;
  -- Simulate loss of housing while the owner is offline; scheduled care
  -- must preserve ownership without requiring a player click.
  update public.player_properties set is_rented_out=true where id=home;
  update animal_kingdom.boarding_scheduler_control set enabled=true,next_after=null where singleton;
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  set local role service_role;
  receipt:=animal_kingdom.run_boarding_tick();
  if receipt->>'skipped' is distinct from 'false' then raise exception 'boarding_tick_failed'; end if;
  reset role;
  if not exists(select 1 from animal_kingdom.emergency_boarding where pet_id=pet.id and returned_at is null)
    or not exists(select 1 from public.player_pets where id=pet.id and memorialized_at is null) then raise exception 'offline_boarding_failed'; end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  select * into strict stats from public.get_pet_care_status(p);
  if stats.care_status is distinct from 'temporary_boarding' then raise exception 'boarding_status_failed'; end if;
  begin
    perform public.perform_pet_basic_care(p,pet.id,'feed');
    raise exception 'boarded_care_allowed';
  exception when raise_exception then
    if sqlerrm<>'pet_care_requires_home' then raise; end if;
  end;
  reset role;
  update public.player_properties set is_rented_out=false where id=home;
  set local role authenticated;
  select * into strict stats from public.get_pet_care_status(p);
  if stats.care_status is distinct from 'return_home_available' then raise exception 'return_status_failed'; end if;
  perform public.reconcile_pet_boarding(p);
  select * into strict stats from public.get_pet_care_status(p);
  if stats.care_status is distinct from 'approved_home' then raise exception 'return_home_failed'; end if;
  if (select variant_id from public.pet_appearances where pet_id=pet.id) is distinct from v_variant then raise exception 'appearance_changed_on_boarding'; end if;
  if not exists(select 1 from public.player_pets where id=pet.id and name='Ziggy' and bond=2) then raise exception 'pet_history_lost'; end if;
  reset role;
  if (select count(*) from animal_kingdom.emergency_boarding where pet_id=pet.id and returned_at is not null)<>1 then raise exception 'boarding_history_invalid'; end if;
  -- Free play above must not grant a benefit with the release switch off.
  if exists(select 1 from public.wellness_activity_log where profile_id=p and catalog_slug='pet-companionship-v1') then raise exception 'disabled_benefit_awarded'; end if;
  if has_function_privilege('authenticated','animal_kingdom.apply_companion_benefit(uuid,uuid,timestamptz)','execute') then raise exception 'direct_benefit_claim_exposed'; end if;
  select id into strict v_catalog from public.wellness_activity_catalog where slug='pet-companionship-v1' and not is_active;
  update public.profiles set happiness=50,mood=50,stress=50,fatigue=50 where id=p;
  update animal_kingdom.companion_benefit_control set enabled=true where singleton;
  update public.player_pets set last_played_at=clock_timestamp()-interval '5 hours',last_fed_at=clock_timestamp()-interval '1 hour' where id=pet.id;
  set local role authenticated;
  begin
    insert into public.wellness_activity_log(user_id,profile_id,catalog_id,catalog_slug,category,cooldown_until,stat_delta,cost_cents)
    values(u,p,v_catalog,'pet-companionship-v1','recovery',now(),'{}',0);
    raise exception 'forged_receipt_allowed';
  exception when insufficient_privilege then null;
  end;
  v_benefit:=public.get_pet_companion_benefit_status(p);
  if v_benefit->>'status' is distinct from 'within_limit' then raise exception 'available_status_invalid'; end if;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'reward_play_failed'; end if;
  v_benefit:=public.get_pet_companion_benefit_status(p);
  if v_benefit->>'status' is distinct from 'cooldown' or v_benefit->>'next_reward_at' is null
    or v_benefit->'last_reward'->>'happiness' is distinct from '1' or v_benefit->'last_reward'->>'stress' is distinct from '-1' or v_benefit->'last_reward'->>'fatigue' is distinct from '-1' then raise exception 'earned_status_invalid'; end if;
  if public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'duplicate_play_allowed'; end if;
  reset role;
  if not exists(select 1 from public.profiles where id=p and happiness=51 and mood=51 and stress=49 and fatigue=49)
    or (select count(*) from public.wellness_activity_log where profile_id=p and catalog_slug='pet-companionship-v1')<>1 then raise exception 'first_benefit_invalid'; end if;
  update public.player_pets set last_played_at=clock_timestamp()-interval '5 hours' where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'care_blocked_by_benefit_cap'; end if;
  reset role;
  if not exists(select 1 from public.profiles where id=p and happiness=51 and mood=51 and stress=49 and fatigue=49)
    or (select count(*) from public.wellness_activity_log where profile_id=p and catalog_slug='pet-companionship-v1')<>1 then raise exception 'daily_benefit_cap_failed'; end if;
  -- Simulate the next eligible day and a stronger bond; clamp actual deltas.
  update public.wellness_activity_log set performed_at=clock_timestamp()-interval '25 hours' where profile_id=p and catalog_slug='pet-companionship-v1';
  update public.profiles set happiness=99,mood=99,stress=1,fatigue=1 where id=p;
  update public.player_pets set bond=50,last_played_at=clock_timestamp()-interval '5 hours' where id=pet.id;
  set local role authenticated;
  if not public.perform_pet_basic_care(p,pet.id,'play') then raise exception 'bonded_play_failed'; end if;
  v_benefit:=public.get_pet_companion_benefit_status(p);
  if v_benefit->'last_reward'->>'happiness' is distinct from '1' or v_benefit->'last_reward'->>'mood' is distinct from '1' or v_benefit->'last_reward'->>'stress' is distinct from '-1' then raise exception 'clamped_receipt_invalid'; end if;
  reset role;
  if not exists(select 1 from public.profiles where id=p and happiness=100 and mood=100 and stress=0 and fatigue=0)
    or (select count(*) from public.wellness_activity_log where profile_id=p and catalog_slug='pet-companionship-v1')<>2 then raise exception 'bounded_benefit_failed'; end if;
end $journey$;
