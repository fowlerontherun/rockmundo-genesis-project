-- Full schema only. Wrapper provides disposable housing/profile fixtures.
do $training$
declare
  p uuid:=current_setting('animal_kingdom.journey_profile')::uuid;
  u uuid:=current_setting('animal_kingdom.journey_user')::uuid;
  home uuid:=current_setting('animal_kingdom.journey_home')::uuid;
  pet public.player_pets;
  progress animal_kingdom.pet_enrichment_progress;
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
end $training$;
