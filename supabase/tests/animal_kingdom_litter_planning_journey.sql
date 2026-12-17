-- Shared disposable planning scenario; all births roll back.
do $planning$
declare
  p uuid:=current_setting('animal_kingdom.journey_profile')::uuid;
  q uuid:=current_setting('animal_kingdom.journey_other_profile')::uuid;
  u uuid:=current_setting('animal_kingdom.journey_user')::uuid;
  w uuid:=current_setting('animal_kingdom.journey_other_user')::uuid;
  home uuid:=current_setting('animal_kingdom.journey_home')::uuid;
  other_home uuid:=current_setting('animal_kingdom.journey_other_home')::uuid;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  c uuid:=gen_random_uuid();
  first_id uuid;
  second_id uuid;
  before_count integer;
  pregnancy uuid;
  rate numeric;
  today_index integer;
  game_date record;
  planned jsonb;
  plan_count integer;
  personality_plan jsonb;
begin
  if has_table_privilege('authenticated','animal_kingdom.offspring_space_reservations','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.offspring_space_reservations','INSERT')
    or has_function_privilege('authenticated','animal_kingdom.reserve_litter_space(uuid,uuid)','EXECUTE') then
    raise exception 'litter_planning_privilege_leak';
  end if;
  while mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||a::text),1,8))::bit(32)::bigint,2)<>0 or animal_kingdom.syrian_appearance_v1(a) like '%-banded' loop a:=gen_random_uuid(); end loop;
  while mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||b::text),1,8))::bit(32)::bigint,2)<>1 loop b:=gen_random_uuid(); end loop;
  while mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||c::text),1,8))::bit(32)::bigint,2)<>1 or animal_kingdom.syrian_appearance_v1(c) like '%-banded' loop c:=gen_random_uuid(); end loop;
  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(a,p,'hamster:syrian','Plan A','Plan A',gen_random_uuid()),
          (b,q,'hamster:syrian','Plan B','Plan B',gen_random_uuid()),
          (c,q,'hamster:syrian','Plan C','Plan C',gen_random_uuid());
  select count(*) into before_count from public.player_pets;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  -- Roll back the dog fixtures before the existing hamster journey.
  declare
    puppy uuid:=gen_random_uuid();
    sire uuid:=gen_random_uuid();
    reasons text[];
  begin
    if has_function_privilege('authenticated','animal_kingdom.dog_welfare_blockers(uuid,uuid,integer)','EXECUTE')
      or has_table_privilege('authenticated','animal_kingdom.dog_home_reviews','UPDATE') then raise exception 'dog_privileges'; end if;
    insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
      values(puppy,p,'dog:poodle','Pip','Pip',gen_random_uuid());
    reasons:=animal_kingdom.dog_welfare_blockers(p,puppy,4);
    if not reasons @> array['dog_breeding_locked','dog_care_disabled','recent_feeding_required','recent_exercise_required',
      'recent_wellness_check_required','dog_home_review_required'] then raise exception 'missing_checks %',reasons; end if;
    if not animal_kingdom.dog_welfare_blockers(q,puppy,0) @> array['dog_unavailable']
      or not animal_kingdom.dog_welfare_blockers(p,a,0) @> array['dog_unavailable'] then raise exception 'wrong_dog'; end if;
    insert into animal_kingdom.dog_home_reviews(profile_id,property_id,companion_spaces) values(p,home,5);
    insert into animal_kingdom.emergency_boarding(pet_id) values(puppy);
    reasons:=animal_kingdom.dog_welfare_blockers(p,puppy,4);
    if not reasons @> array['temporary_boarding','nursery_review_required','exercise_space_required','insufficient_companion_spaces']
      then raise exception 'dog_capacity %',reasons; end if;
    update animal_kingdom.dog_home_reviews set companion_spaces=6,nursery_approved=true,exercise_space=true where profile_id=p;
    update public.player_pets set last_fed_at=now(),last_played_at=now(),last_wellness_check_at=now(),energy_after_play=0 where id=puppy;
    reasons:=animal_kingdom.dog_welfare_blockers(p,puppy,4);
    if not reasons @> array['temporary_boarding','rest_required','dog_breeding_locked']
      or reasons && array['nursery_review_required','exercise_space_required','insufficient_companion_spaces','recent_feeding_required',
      'recent_wellness_check_required','recent_exercise_required'] then raise exception 'dog_recheck %',reasons; end if;
    update animal_kingdom.breeding_invitation_control set enabled=true;
    update animal_kingdom.litter_planning_control set enabled=true;
    update public.pet_species_care_rules set pilot_enabled=true where species='dog';
    update animal_kingdom.emergency_boarding set returned_at=now() where pet_id=puppy;
    insert into animal_kingdom.housing_approvals(profile_id,property_id) values(q,other_home);
    insert into animal_kingdom.dog_home_reviews(profile_id,property_id,companion_spaces,exercise_space) values(q,other_home,4,true);
    insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
      values(sire,q,'dog:labrador','Max','Max',gen_random_uuid());
    select real_world_days_per_game_month into strict rate from public.game_calendar_config where is_active;
    select (game_year-1)*360+(game_month-1)*30+game_day-1 into today_index from public.rockmundo_game_date_at(now());
    update public.player_pets set last_fed_at=now(),last_played_at=now(),last_wellness_check_at=now(),
      energy_after_play=100,birth_game_day_index=today_index-720,birth_calendar_days_per_month=rate where id in(puppy,sire);
    insert into animal_kingdom.dog_pair_reviews values(puppy,sire,now()+interval '4 days',true);
    perform set_config('request.jwt.claim.sub',w::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
    perform animal_kingdom.set_breeder_opt_in(q,sire,true);
    perform set_config('request.jwt.claim.sub',u::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
    if public.pet_partner_options(p,puppy)->'matches'<>'[]'::jsonb then raise exception 'unlisted_search'; end if;
    perform public.set_pet_listing(p,puppy,true);
    if public.pet_partner_options(p,puppy)#>>'{matches,0,id}' is distinct from sire::text then raise exception 'missing_dog_match'; end if;
    first_id:=public.send_pet_invitation(p,puppy,sire,sire);
    if public.send_pet_invitation(p,puppy,sire,sire) is distinct from first_id then raise exception 'send_retry'; end if;
    if public.pet_partner_options(p,puppy)#>>'{matches,0,invited}' is distinct from 'true' then raise exception 'missing_sent_state'; end if;
    begin
      perform animal_kingdom.reserve_dog_space(p,first_id);
      raise exception 'pending_hold_allowed';
    exception when raise_exception then if sqlerrm<>'dog_consent_required' then raise; end if; end;
    perform set_config('request.jwt.claim.sub',w::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
    if not exists(select 1 from public.get_pet_invitations(q) where invitation_id=first_id
      and incoming and own_pet='Max' and other_pet='Pip' and status='pending') then raise exception 'incoming_missing'; end if;
    begin
      perform public.get_pet_invitations(p);
      raise exception 'wrong_inbox_visible';
    exception when insufficient_privilege then null; end;
    perform public.respond_pet_invitation(q,first_id,'accept');
    begin
      perform animal_kingdom.reserve_dog_space(q,first_id);
      raise exception 'wrong_host_allowed';
    exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claim.sub',u::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
    begin
      perform animal_kingdom.reserve_dog_space(p,first_id);
      raise exception 'overbooking_allowed';
    exception when raise_exception then if sqlerrm<>'dog_welfare_review_required' then raise; end if; end;
    update animal_kingdom.dog_home_reviews set companion_spaces=10 where profile_id=p;
    perform animal_kingdom.reserve_dog_space(p,first_id);
    if animal_kingdom.reserve_dog_space(p,first_id)<>8 then raise exception 'dog_retry_failed'; end if;
    if not exists(select 1 from animal_kingdom.offspring_space_reservations where invitation_id=first_id and reserved_slots=8)
      then raise exception 'dog_hold_missing'; end if;
    begin
      perform animal_kingdom.start_dog_pregnancy(p,first_id);
      raise exception 'disabled_dog_start_allowed';
    exception when raise_exception then if sqlerrm<>'dog_pregnancy_disabled' then raise; end if; end;
    update animal_kingdom.dog_pregnancy_control set enabled=true;
    update animal_kingdom.pregnancy_start_control set enabled=true;
    begin
      perform animal_kingdom.start_dog_pregnancy(p,first_id);
      raise exception 'missing_traits_allowed';
    exception when raise_exception then if sqlerrm<>'dog_personality_required' then raise; end if; end;
    insert into public.pet_personalities(pet_id,trait) values(puppy,'calm'),(sire,'shy');
    begin
      perform public.set_pet_listing(p,puppy,false);
      perform animal_kingdom.start_dog_pregnancy(p,first_id);
      raise exception 'withdrawn_start_allowed';
    exception when raise_exception then if sqlerrm<>'dog_hold_required' then raise; end if; end;
    if not exists(select 1 from public.get_pet_invitations(p) where invitation_id=first_id
      and not incoming and status='accepted') then raise exception 'sent_missing'; end if;
    pregnancy:=animal_kingdom.start_dog_pregnancy(p,first_id);
    if exists(select 1 from public.get_pet_invitations(p) where invitation_id=first_id) then raise exception 'committed_visible'; end if;
    begin
      perform public.respond_pet_invitation(p,first_id,'withdraw');
      raise exception 'committed_withdrawn';
    exception when raise_exception then if sqlerrm<>'invitation_already_committed' then raise; end if; end;
    if animal_kingdom.start_dog_pregnancy(p,first_id) is distinct from pregnancy
      or exists(select 1 from animal_kingdom.offspring_space_reservations where invitation_id=first_id)
      or not exists(select 1 from animal_kingdom.pet_pregnancies h where h.id=pregnancy
        and h.due_game_day=today_index+63 and h.expected_offspring between 1 and 8
        and h.expected_offspring=(select count(*) from animal_kingdom.puppy_plans where litter_id=pregnancy))
      then raise exception 'dog_start_invalid'; end if;
    begin
      perform animal_kingdom.complete_pet_birth(pregnancy);
      raise exception 'dog_used_hamster_birth';
    exception when raise_exception then if sqlerrm<>'species_birth_unavailable' then raise; end if; end;
    perform public.set_pet_listing(p,puppy,false);
    if not exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy and reserved_slots=8)
      then raise exception 'dog_commitment_lost'; end if;
    if not exists(select 1 from public.get_pet_pregnancy_status(p) where mother_id=puppy and stage='gestating'
      and days_left=63 and duration=63) then raise exception 'pregnancy_summary_invalid'; end if;
    begin
      perform public.get_pet_pregnancy_status(q);
      raise exception 'other_profile_summary_exposed';
    exception when insufficient_privilege then null; end;
    if has_function_privilege('authenticated','animal_kingdom.complete_dog_birth(uuid)','EXECUTE') then
      raise exception 'dog_birth_exposed'; end if;
    begin
      perform animal_kingdom.complete_dog_birth(pregnancy);
      raise exception 'early_dog_birth';
    exception when raise_exception then if sqlerrm<>'birth_not_due' then raise; end if; end;
    update animal_kingdom.pet_pregnancies set started_game_day=today_index-65 where id=pregnancy;
    select expected_offspring into plan_count from animal_kingdom.pet_pregnancies where id=pregnancy;
    begin
      update animal_kingdom.dog_home_reviews set nursery_approved=false where profile_id=p;
      perform animal_kingdom.complete_dog_birth(pregnancy);
      perform animal_kingdom.reconcile_emergency_boarding(p);
      if (select count(*) from animal_kingdom.emergency_boarding e join animal_kingdom.puppy_plans d
          on e.pet_id=d.puppy_id where d.litter_id=pregnancy and e.nursery and e.returned_at is null)<>plan_count
        then raise exception 'dog_nursery_missing'; end if;
      update animal_kingdom.dog_home_reviews set nursery_approved=true where profile_id=p;
      perform animal_kingdom.reconcile_emergency_boarding(p);
      if exists(select 1 from animal_kingdom.emergency_boarding e join animal_kingdom.puppy_plans d
          on e.pet_id=d.puppy_id where d.litter_id=pregnancy and e.returned_at is null)
        then raise exception 'dog_return_failed'; end if;
      raise exception 'rewind_dog_nursery';
    exception when raise_exception then if sqlerrm<>'rewind_dog_nursery' then raise; end if; end;
    update animal_kingdom.boarding_scheduler_control set enabled=true;
    perform animal_kingdom.run_boarding_tick();
    if exists(select 1 from animal_kingdom.pet_pregnancies where id=pregnancy and completed_game_day is not null)
      then raise exception 'disabled_birth_processing'; end if;
    update animal_kingdom.boarding_scheduler_control set births_enabled=true;
    update animal_kingdom.pet_pregnancies set calendar_days_per_month=rate+1 where id=pregnancy;
    if (animal_kingdom.run_boarding_tick()->>'birth_failures')::integer is distinct from 1
      then raise exception 'birth_failure_not_counted'; end if;
    if not exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy)
      or not exists(select 1 from animal_kingdom.pet_pregnancies where id=pregnancy and birth_error_state is not null)
      then raise exception 'failed_birth_lost'; end if;
    update animal_kingdom.pet_pregnancies set calendar_days_per_month=rate where id=pregnancy;
    if (animal_kingdom.run_boarding_tick()->>'litters')::integer is distinct from 1
      then raise exception 'dog_tick_failed'; end if;
    if (animal_kingdom.run_boarding_tick()->>'litters')::integer is distinct from 0
      then raise exception 'duplicate_dog_tick'; end if;
    if animal_kingdom.complete_dog_birth(pregnancy) is distinct from plan_count then raise exception 'dog_retry_invalid'; end if;
    if exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy)
      or not animal_kingdom.pet_recovery_blockers(puppy) @> array['recovery_in_progress']
      or not exists(select 1 from animal_kingdom.pet_pregnancies where id=pregnancy and recovery_until_game_day=today_index+178)
      or (select count(*) from animal_kingdom.puppy_plans d join public.player_pets pp on pp.id=d.puppy_id
        join public.pet_personalities t on t.pet_id=pp.id and t.trait=d.trait
        join animal_kingdom.pet_lifetimes l on l.pet_id=pp.id and l.lifespan_game_days=d.lifespan_game_days
        where d.litter_id=pregnancy and pp.profile_id=p and pp.breed_id='dog:mixed'
          and pp.birth_game_day_index=today_index-2 and not exists(
            select 1 from animal_kingdom.emergency_boarding where pet_id=pp.id))<>plan_count
      then raise exception 'dog_birth_invalid'; end if;
    if not exists(select 1 from public.get_pet_pregnancy_status(p) where mother_id=puppy and stage='recovering'
      and days_left=178 and duration=180) then raise exception 'recovery_summary_invalid'; end if;
    raise exception 'rewind_dogs';
  exception when raise_exception then if sqlerrm<>'rewind_dogs' then raise; end if;
  end;
  insert into animal_kingdom.breeding_housing_approvals(profile_id,property_id,breed_id,separate_enclosures,nursery_approved)
    values(p,home,'hamster:syrian',6,true);
  update animal_kingdom.breeding_invitation_control set enabled=true where singleton;
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  perform animal_kingdom.set_breeder_opt_in(q,b,true);
  perform animal_kingdom.set_breeder_opt_in(q,c,true);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  perform animal_kingdom.set_breeder_opt_in(p,a,true);
  if jsonb_array_length(public.pet_partner_options(p,a)->'matches')<>2 then raise exception 'missing_hamster_matches'; end if;
  first_id:=public.send_pet_invitation(p,a,b,gen_random_uuid());
  second_id:=animal_kingdom.create_breeding_invitation(p,q,a,c,gen_random_uuid());
  begin
    perform animal_kingdom.reserve_litter_space(p,first_id);
    raise exception 'disabled_reservation_allowed';
  exception when raise_exception then if sqlerrm<>'litter_planning_disabled' then raise; end if;
  end;
  update animal_kingdom.litter_planning_control set enabled=true where singleton;
  begin
    perform animal_kingdom.reserve_litter_space(p,first_id);
    raise exception 'pending_consent_reserved';
  exception when raise_exception then if sqlerrm<>'accepted_consent_required' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  perform animal_kingdom.respond_breeding_invitation(q,first_id,'accept');
  perform animal_kingdom.respond_breeding_invitation(q,second_id,'accept');
  begin
    perform animal_kingdom.reserve_litter_space(q,first_id);
    raise exception 'wrong_owner_reserved';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  begin
    perform animal_kingdom.reserve_litter_space(p,first_id);
    raise exception 'insufficient_capacity_reserved';
  exception when raise_exception then if sqlerrm<>'offspring_space_unavailable' then raise; end if;
  end;
  update animal_kingdom.breeding_housing_approvals set separate_enclosures=7 where profile_id=p;
  if animal_kingdom.reserve_litter_space(p,first_id)<>6 or animal_kingdom.reserve_litter_space(p,first_id)<>6
  then raise exception 'reservation_result_invalid'; end if;
  if (select count(*) from animal_kingdom.offspring_space_reservations where profile_id=p)<>1 then raise exception 'reservation_retry_invalid'; end if;
  begin
    perform animal_kingdom.reserve_litter_space(p,second_id);
    raise exception 'double_reservation_allowed';
  exception when raise_exception then if sqlerrm<>'offspring_space_unavailable' then raise; end if;
  end;
  perform public.respond_pet_invitation(p,first_id,'withdraw');
  if exists(select 1 from animal_kingdom.offspring_space_reservations where invitation_id=first_id) then raise exception 'withdrawn_hold_retained'; end if;
  if animal_kingdom.reserve_litter_space(p,second_id)<>6 then raise exception 'released_space_unavailable'; end if;
  select real_world_days_per_game_month::numeric into strict rate from public.game_calendar_config where is_active;
  select * into strict game_date from public.rockmundo_game_date_at(now());
  today_index:=(game_date.game_year-1)*360+(game_date.game_month-1)*30+game_date.game_day-1;
  if has_function_privilege('authenticated','animal_kingdom.start_pet_pregnancy(uuid,uuid)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.start_pet_pregnancy(uuid,uuid)','EXECUTE')
    or has_table_privilege('authenticated','animal_kingdom.pregnancy_genome_snapshots','SELECT') then raise exception 'pregnancy_start_privilege_leak'; end if;
  begin
    perform animal_kingdom.start_pet_pregnancy(p,second_id);
    raise exception 'disabled_start_allowed';
  exception when raise_exception then if sqlerrm<>'pregnancy_start_disabled' then raise; end if;
  end;
  update animal_kingdom.pregnancy_start_control set enabled=true where singleton;
  begin
    perform animal_kingdom.start_pet_pregnancy(p,second_id);
    raise exception 'young_unfed_pair_started';
  exception when raise_exception then if sqlerrm<>'breeding_pair_not_eligible' then raise; end if;
  end;
  update public.player_pets set birth_game_day_index=today_index-150,birth_calendar_days_per_month=rate,
    last_fed_at=now(),last_wellness_check_at=now() where id in(a,c);
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(q,other_home);
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  begin
    perform animal_kingdom.start_pet_pregnancy(q,second_id);
    raise exception 'wrong_owner_started';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  update animal_kingdom.breeding_housing_approvals set separate_enclosures=6 where profile_id=p;
  begin
    perform animal_kingdom.start_pet_pregnancy(p,second_id);
    raise exception 'failed_space_conversion_started';
  exception when raise_exception then if sqlerrm<>'offspring_space_unavailable' then raise; end if;
  end;
  if exists(select 1 from animal_kingdom.pet_pregnancies where invitation_id=second_id)
    or exists(select 1 from animal_kingdom.pregnancy_genome_snapshots)
    or not exists(select 1 from animal_kingdom.offspring_space_reservations where invitation_id=second_id) then
    raise exception 'failed_start_not_atomic';
  end if;
  update animal_kingdom.breeding_housing_approvals set separate_enclosures=7 where profile_id=p;
  pregnancy:=animal_kingdom.start_pet_pregnancy(p,second_id);
  if animal_kingdom.start_pet_pregnancy(p,second_id) is distinct from pregnancy
    or not exists(select 1 from animal_kingdom.pet_pregnancies h where h.id=pregnancy and h.mother_pet_id=a
      and h.father_pet_id=c and h.expected_offspring between 2 and 6 and h.due_game_day=today_index+18
      and h.recovery_game_days=90)
    or not exists(select 1 from animal_kingdom.pregnancy_genome_snapshots s where s.pregnancy_id=pregnancy
      and s.maternal_genome->>'pet_id'=a::text and s.paternal_genome->>'pet_id'=c::text)
    or not animal_kingdom.pet_recovery_blockers(a) @> array['pregnancy_unresolved'] then
    raise exception 'atomic_pregnancy_start_invalid';
  end if;
  select count(*)::integer,jsonb_agg(to_jsonb(o) order by o.ordinal) into plan_count,planned
    from animal_kingdom.offspring_plans o where o.pregnancy_id=pregnancy;
  if exists(select 1 from animal_kingdom.offspring_plans o where o.pregnancy_id=pregnancy
    and (o.min_days<>720 or o.max_days<>1080 or o.lifespan_game_days<>
      720+mod(animal_kingdom.offspring_draw_v1(pregnancy,o.ordinal,'lifespan'),361))) then
    raise exception 'offspring_lifespan_invalid';
  end if;
  begin
    update animal_kingdom.offspring_plans set lifespan_game_days=case when lifespan_game_days=min_days
      then max_days else min_days end where pregnancy_id=pregnancy;
    raise exception 'offspring_lifespan_mutation_allowed';
  exception when raise_exception then if sqlerrm<>'offspring_plan_immutable' then raise; end if;
  end;
  update public.pet_breeds set lifespan_max_years=4 where id='hamster:syrian';
  if animal_kingdom.plan_pet_offspring(pregnancy) is distinct from plan_count then
    raise exception 'offspring_lifespan_retry_failed';
  end if;
  update public.pet_breeds set lifespan_max_years=3 where id='hamster:syrian';
  if plan_count is distinct from (select expected_offspring from animal_kingdom.pet_pregnancies where id=pregnancy)
    or animal_kingdom.plan_pet_offspring(pregnancy) is distinct from plan_count
    or (select jsonb_agg(to_jsonb(o) order by o.ordinal) from animal_kingdom.offspring_plans o where o.pregnancy_id=pregnancy) is distinct from planned then
    raise exception 'offspring_plan_retry_invalid';
  end if;
  if exists(select 1 from animal_kingdom.offspring_plans o
    join animal_kingdom.pet_genomes m on m.pet_id=a
    join animal_kingdom.pet_genomes f on f.pet_id=c
    cross join lateral (select
      case when mod(animal_kingdom.offspring_draw_v1(pregnancy,o.ordinal,'maternal-pigment'),2)=0
        then m.pigment_a else m.pigment_b end as mat,
      case when mod(animal_kingdom.offspring_draw_v1(pregnancy,o.ordinal,'paternal-pigment'),2)=0
        then f.pigment_a else f.pigment_b end as pat,
      mod(animal_kingdom.offspring_draw_v1(pregnancy,o.ordinal,'pigment-mutation'),512) as roll) d
    cross join lateral (select case when roll=0 then (array[2,1,4,3])[mat] else mat end as x,
      case when roll=1 then (array[2,1,4,3])[pat] else pat end as y) changed
    where o.pregnancy_id=pregnancy and not (
      o.pigment_mutation=(case roll when 0 then 'maternal' when 1 then 'paternal' else 'none' end)
      and o.pigment_a=least(x,y) and o.pigment_b=greatest(x,y)
      and o.band_a in(m.band_a,m.band_b) and o.band_b in(f.band_a,f.band_b)
      and o.coat_id=animal_kingdom.genome_coat_v1(o.pigment_a,o.pigment_b,o.band_a,o.band_b))) then
    raise exception 'offspring_inheritance_invalid';
  end if;
  if has_table_privilege('authenticated','animal_kingdom.offspring_plans','SELECT')
    or has_function_privilege('authenticated','animal_kingdom.plan_pet_offspring(uuid)','EXECUTE')
    or exists(select 1 from animal_kingdom.offspring_plans o join public.player_pets pp on pp.id=o.offspring_id) then
    raise exception 'offspring_plan_visibility_invalid';
  end if;
  begin
    update animal_kingdom.offspring_plans set sex=case when sex='female' then 'male' else 'female' end where pregnancy_id=pregnancy;
    raise exception 'offspring_plan_mutation_allowed';
  exception when raise_exception then if sqlerrm<>'offspring_plan_immutable' then raise; end if;
  end;
  -- Exact weighting boundaries, including the independent branch.
  if animal_kingdom.inherited_personality_v1('calm','curious',34,0) is distinct from 'calm'
    or animal_kingdom.inherited_personality_v1('calm','curious',35,0) is distinct from 'curious'
    or animal_kingdom.inherited_personality_v1('calm','curious',69,0) is distinct from 'curious'
    or animal_kingdom.inherited_personality_v1('calm','curious',70,0) is distinct from 'playful'
    or animal_kingdom.inherited_personality_v1('calm','curious',99,6) is distinct from 'calm'
    or animal_kingdom.inherited_personality_v1('unknown','calm',0,0) is not null
    or animal_kingdom.inherited_personality_v1('calm','curious',100,0) is not null then
    raise exception 'personality_distribution_invalid';
  end if;
  select jsonb_agg(to_jsonb(o) order by o.ordinal) into personality_plan
    from animal_kingdom.offspring_personality_plans o where o.pregnancy_id=pregnancy;
  if (select count(*) from animal_kingdom.offspring_personality_plans where pregnancy_id=pregnancy)<>plan_count
    or animal_kingdom.plan_offspring_personalities(pregnancy) is distinct from plan_count
    or (select jsonb_agg(to_jsonb(o) order by o.ordinal) from animal_kingdom.offspring_personality_plans o where o.pregnancy_id=pregnancy) is distinct from personality_plan
    or not exists(select 1 from animal_kingdom.pregnancy_personality_snapshots s
      join public.pet_personalities m on m.pet_id=a
      join public.pet_personalities f on f.pet_id=c
      where s.pregnancy_id=pregnancy and s.maternal_trait=m.trait and s.paternal_trait=f.trait) then
    raise exception 'personality_plan_retry_invalid';
  end if;
  if has_table_privilege('authenticated','animal_kingdom.offspring_personality_plans','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.pregnancy_personality_snapshots','SELECT')
    or has_function_privilege('authenticated','animal_kingdom.plan_offspring_personalities(uuid)','EXECUTE') then
    raise exception 'personality_plan_privilege_leak';
  end if;
  begin
    update animal_kingdom.offspring_personality_plans set trait=case when trait='calm' then 'playful' else 'calm' end where pregnancy_id=pregnancy;
    raise exception 'offspring_personality_mutation_allowed';
  exception when raise_exception then if sqlerrm<>'offspring_plan_immutable' then raise; end if;
  end;
  if animal_kingdom.commit_pregnancy_space(p,pregnancy)<>6
    or animal_kingdom.commit_pregnancy_space(p,pregnancy)<>6
    or exists(select 1 from animal_kingdom.offspring_space_reservations where invitation_id=second_id)
    or not exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy and reserved_slots=6) then
    raise exception 'durable_space_conversion_invalid'; end if;
  if has_function_privilege('authenticated','animal_kingdom.commit_pregnancy_space(uuid,uuid)','EXECUTE')
    or has_table_privilege('authenticated','animal_kingdom.pregnancy_space_commitments','SELECT') then raise exception 'durable_space_privilege_leak'; end if;
  begin
    perform animal_kingdom.reserve_litter_space(p,second_id);
    raise exception 'committed_invitation_reserved_again';
  exception when raise_exception then if sqlerrm<>'invitation_already_committed' then raise; end if;
  end;
  perform animal_kingdom.set_breeder_opt_in(p,a,false);
  if not exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy)
    or not animal_kingdom.offspring_space_blockers(p,'hamster:syrian',1) @> array['insufficient_separate_enclosures'] then
    raise exception 'durable_space_lost_on_withdrawal'; end if;
  if exists(select 1 from animal_kingdom.offspring_space_reservations where profile_id=p)
    or (select count(*) from public.player_pets)<>before_count then raise exception 'opt_out_or_pet_count_invalid'; end if;
  if has_function_privilege('authenticated','animal_kingdom.complete_pet_birth(uuid)','EXECUTE')
    or has_function_privilege('service_role','animal_kingdom.complete_pet_birth(uuid)','EXECUTE') then
    raise exception 'birth_access_leak';
  end if;
  begin
    perform animal_kingdom.complete_pet_birth(pregnancy);
    raise exception 'early_birth_allowed';
  exception when raise_exception then if sqlerrm<>'birth_not_due' then raise; end if;
  end;
  update animal_kingdom.pet_pregnancies set started_game_day=today_index-20 where id=pregnancy;
  if has_function_privilege('authenticated','animal_kingdom.nursery_home_ready(uuid)','EXECUTE') then
    raise exception 'nursery_access_leak';
  end if;
  begin
    delete from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy;
    perform animal_kingdom.complete_pet_birth(pregnancy);
    raise exception 'missing_commitment_accepted';
  exception when raise_exception then if sqlerrm<>'birth_commitment_invalid' then raise; end if;
  end;
  -- Exercise the emergency path, then rewind to check normal placement too.
  begin
    delete from animal_kingdom.housing_approvals where profile_id=p;
    perform animal_kingdom.complete_pet_birth(pregnancy);
    perform animal_kingdom.complete_pet_birth(pregnancy);
    if (select count(*) from animal_kingdom.emergency_boarding eb
      join animal_kingdom.offspring_plans o on o.offspring_id=eb.pet_id
      join public.player_pets pp on pp.id=eb.pet_id and pp.profile_id=p
      where o.pregnancy_id=pregnancy and eb.nursery and eb.returned_at is null)<>plan_count
      or exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy)
      then raise exception 'nursery_admission_failed'; end if;
    perform animal_kingdom.reconcile_emergency_boarding(p);
    if not exists(select 1 from animal_kingdom.emergency_boarding where pet_id=a and not nursery
      and returned_at is null) then raise exception 'ordinary_boarding_missing'; end if;
    insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
    update animal_kingdom.breeding_housing_approvals set separate_enclosures=1 where profile_id=p;
    perform animal_kingdom.reconcile_emergency_boarding(p);
    if exists(select 1 from animal_kingdom.emergency_boarding eb
      join animal_kingdom.offspring_plans o on o.offspring_id=eb.pet_id
      where o.pregnancy_id=pregnancy and eb.returned_at is not null) then raise exception 'premature_return'; end if;
    if exists(select 1 from animal_kingdom.emergency_boarding where pet_id=a and returned_at is null)
      then raise exception 'ordinary_return_blocked'; end if;
    update animal_kingdom.breeding_housing_approvals set separate_enclosures=7,nursery_approved=false where profile_id=p;
    perform animal_kingdom.reconcile_emergency_boarding(p);
    if exists(select 1 from animal_kingdom.emergency_boarding eb
      join animal_kingdom.offspring_plans o on o.offspring_id=eb.pet_id
      where o.pregnancy_id=pregnancy and eb.returned_at is not null) then raise exception 'unapproved_return'; end if;
    update animal_kingdom.breeding_housing_approvals set nursery_approved=true where profile_id=p;
    perform animal_kingdom.reconcile_emergency_boarding(p);
    perform animal_kingdom.reconcile_emergency_boarding(p);
    if (select count(*) from animal_kingdom.emergency_boarding eb
      join animal_kingdom.offspring_plans o on o.offspring_id=eb.pet_id
      where o.pregnancy_id=pregnancy and eb.nursery and eb.returned_at is not null)<>plan_count
      then raise exception 'nursery_return_failed'; end if;
    raise exception 'rewind_nursery';
  exception when raise_exception then if sqlerrm<>'rewind_nursery' then raise; end if;
  end;
  begin
    delete from animal_kingdom.offspring_personality_plans where pregnancy_id=pregnancy and ordinal=plan_count;
    perform animal_kingdom.complete_pet_birth(pregnancy);
    raise exception 'partial_birth_allowed';
  exception when raise_exception then if sqlerrm<>'birth_plan_incomplete' then raise; end if;
  end;
  if not exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy)
    or (select count(*) from public.player_pets)<>before_count then raise exception 'birth_rollback_failed'; end if;
  update public.pet_breeds set lifespan_min_years=4,lifespan_max_years=5 where id='hamster:syrian';
  update animal_kingdom.boarding_scheduler_control set enabled=true,births_enabled=true;
  if (animal_kingdom.run_boarding_tick()->>'litters')::integer is distinct from 1 then raise exception 'birth_failed'; end if;
  if animal_kingdom.complete_pet_birth(pregnancy) is distinct from plan_count then raise exception 'birth_retry_failed'; end if;
  if exists(select 1 from animal_kingdom.emergency_boarding eb join animal_kingdom.offspring_plans o
      on o.offspring_id=eb.pet_id where o.pregnancy_id=pregnancy)
    or (select count(*) from public.player_pets)<>before_count+plan_count
    or exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=pregnancy)
    or not exists(select 1 from animal_kingdom.pet_pregnancies where id=pregnancy
      and completed_game_day=today_index-2 and recovery_until_game_day=today_index+88)
    then raise exception 'birth_settlement_invalid'; end if;
  if (select count(*) from animal_kingdom.offspring_plans o
      join animal_kingdom.offspring_personality_plans t using(pregnancy_id,ordinal)
      join public.player_pets pp on pp.id=o.offspring_id and pp.profile_id=p
      join animal_kingdom.pet_lifetimes l on l.pet_id=pp.id and l.lifespan_game_days=o.lifespan_game_days
      join public.pet_appearances v on v.pet_id=pp.id and v.variant_id=o.coat_id
      join public.pet_personalities k on k.pet_id=pp.id and k.trait=t.trait
      join animal_kingdom.pet_parentage r on r.pet_id=pp.id and r.parent_a=a and r.parent_b=c and r.generation=1
      join animal_kingdom.pet_genomes z on z.pet_id=pp.id and z.origin='offspring'
        and (z.sex,z.pigment_a,z.pigment_b,z.band_a,z.band_b)=(o.sex,o.pigment_a,o.pigment_b,o.band_a,o.band_b)
      where o.pregnancy_id=pregnancy and pp.birth_game_day_index=today_index-2
        and pp.birth_calendar_days_per_month=rate)<>plan_count then raise exception 'offspring_mismatch'; end if;
end $planning$;
