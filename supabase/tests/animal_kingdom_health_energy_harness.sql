begin;
do $health$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  u uuid := '20000000-0000-0000-0000-000000000001';
  other_u uuid := '20000000-0000-0000-0000-000000000002';
  home uuid := '43000000-0000-0000-0000-000000000002';
  v_pet uuid;
  stats record;
begin
  select id into strict v_pet from public.player_pets where profile_id=p;
  if (select count(*) from public.pet_species_care_rules)<>5
    or (select count(*) from public.pet_species_care_rules where pilot_enabled)<>1
    or (select count(*) from public.pet_species_care_rules where companionship_required)<>2 then
    raise exception 'species_rules_invalid';
  end if;
  if has_table_privilege('authenticated','public.pet_species_care_rules','UPDATE')
    or has_function_privilege('anon','public.get_pet_health(uuid)','EXECUTE') then
    raise exception 'health_privilege_leak';
  end if;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  if not public.perform_pet_basic_care(p,v_pet,'play') then raise exception 'play_failed'; end if;
  select * into strict stats from public.get_pet_health(p);
  if stats.energy<>80 or stats.health<>100 or not stats.wellness_check_ready then raise exception 'energy_cost_invalid'; end if;
  if not public.perform_pet_basic_care(p,v_pet,'wellness_check') then raise exception 'check_failed'; end if;
  if public.perform_pet_basic_care(p,v_pet,'wellness_check') then raise exception 'check_cooldown_failed'; end if;
  select * into strict stats from public.get_pet_health(p);
  if stats.wellness_check_ready or stats.last_wellness_check_at is null then raise exception 'check_not_recorded'; end if;
  reset role;
  update public.player_pets set energy_after_play=0,last_played_at=now()-interval '100 days' where id=v_pet;
  set local role authenticated;
  select * into strict stats from public.get_pet_health(p);
  if stats.energy<>100 or stats.health<>100 then raise exception 'offline_recovery_failed'; end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  if exists(select 1 from public.get_pet_health(p)) then raise exception 'foreign_health_read'; end if;
  begin
    perform public.perform_pet_basic_care(p,v_pet,'wellness_check');
    raise exception 'foreign_check_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  insert into animal_kingdom.emergency_boarding(pet_id) values(v_pet);
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  begin
    perform public.perform_pet_basic_care(p,v_pet,'wellness_check');
    raise exception 'boarded_check_allowed';
  exception when raise_exception then
    if sqlerrm<>'pet_care_requires_home' then raise; end if;
  end;
  reset role;
end $health$;
rollback;
