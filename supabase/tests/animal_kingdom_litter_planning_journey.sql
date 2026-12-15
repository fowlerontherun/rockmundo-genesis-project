-- Shared disposable planning scenario; no offspring are created.
do $planning$
declare
  p uuid:=current_setting('animal_kingdom.journey_profile')::uuid;
  q uuid:=current_setting('animal_kingdom.journey_other_profile')::uuid;
  u uuid:=current_setting('animal_kingdom.journey_user')::uuid;
  w uuid:=current_setting('animal_kingdom.journey_other_user')::uuid;
  home uuid:=current_setting('animal_kingdom.journey_home')::uuid;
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
begin
  if has_table_privilege('authenticated','animal_kingdom.offspring_space_reservations','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.offspring_space_reservations','INSERT')
    or has_function_privilege('authenticated','animal_kingdom.reserve_litter_space(uuid,uuid)','EXECUTE') then
    raise exception 'litter_planning_privilege_leak';
  end if;
  while mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||a::text),1,8))::bit(32)::bigint,2)<>0 loop a:=gen_random_uuid(); end loop;
  while mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||b::text),1,8))::bit(32)::bigint,2)<>1 loop b:=gen_random_uuid(); end loop;
  while mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||c::text),1,8))::bit(32)::bigint,2)<>1 loop c:=gen_random_uuid(); end loop;
  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(a,p,'hamster:syrian','Plan A','Plan A',gen_random_uuid()),
          (b,q,'hamster:syrian','Plan B','Plan B',gen_random_uuid()),
          (c,q,'hamster:syrian','Plan C','Plan C',gen_random_uuid());
  select count(*) into before_count from public.player_pets;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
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
  first_id:=animal_kingdom.create_breeding_invitation(p,q,a,b,gen_random_uuid());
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
    or (select count(*) from animal_kingdom.offspring_space_reservations where profile_id=p)<>1 then raise exception 'reservation_retry_invalid'; end if;
  begin
    perform animal_kingdom.reserve_litter_space(p,second_id);
    raise exception 'double_reservation_allowed';
  exception when raise_exception then if sqlerrm<>'offspring_space_unavailable' then raise; end if;
  end;
  perform animal_kingdom.respond_breeding_invitation(p,first_id,'withdraw');
  if exists(select 1 from animal_kingdom.offspring_space_reservations where invitation_id=first_id) then raise exception 'withdrawn_hold_retained'; end if;
  if animal_kingdom.reserve_litter_space(p,second_id)<>6 then raise exception 'released_space_unavailable'; end if;
  select real_world_days_per_game_month::numeric into strict rate from public.game_calendar_config where is_active;
  select * into strict game_date from public.rockmundo_game_date_at(now());
  today_index:=(game_date.game_year-1)*360+(game_date.game_month-1)*30+game_date.game_day-1;
  -- Synthetic lifecycle fixture: actual start transaction is not implemented.
  insert into animal_kingdom.pet_pregnancies(invitation_id,mother_pet_id,father_pet_id,owner_profile_id,breed_id,calendar_days_per_month,started_game_day,gestation_game_days,recovery_game_days,expected_offspring)
    values(second_id,a,c,p,'hamster:syrian',rate,today_index,18,90,4) returning id into pregnancy;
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
end $planning$;
