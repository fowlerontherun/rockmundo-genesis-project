-- Full-schema disposable test only. All changes roll back.
begin;
do $test$
declare
  p uuid;
  other_p uuid;
  u uuid:='a1100000-0000-4000-8000-000000000001';
begin
  select id into strict p from public.profiles where user_id=u and is_active and deleted_at is null and died_at is null;
  select id into strict other_p from public.profiles where user_id='a1100000-0000-4000-8000-000000000002' and is_active and deleted_at is null and died_at is null;
  if has_function_privilege('authenticated','animal_kingdom.animal_skill_prerequisites_met(uuid,text)','execute')
    or has_function_privilege('authenticated','animal_kingdom.guard_animal_skill_progress()','execute') then
    raise exception 'private_skill_guard_exposed';
  end if;
  begin
    insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_basic_care',1,0);
    raise exception 'inactive_skill_write_succeeded';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_skill_locked' then raise; end if;
  end;
  -- Temporarily activate selected skills to exercise actual write-time gates.
  update public.skill_definitions set is_active=true,is_hidden=false
  where slug in ('animal_basic_care','animal_nutrition','animal_behaviour','animal_handling','animal_first_aid','animal_genetics','animal_breeding');
  insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_basic_care',15,0);
  insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_behaviour',15,0),(p,'animal_nutrition',10,0);
  insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_genetics',15,0),(p,'animal_first_aid',10,0);
  begin
    insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_breeding',1,0);
    raise exception 'missing_third_parent_allowed';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_skill_locked' then raise; end if;
  end;
  insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_handling',9,0);
  if animal_kingdom.animal_skill_prerequisites_met(p,'animal_breeding') then raise exception 'below_threshold_allowed'; end if;
  update public.skill_progress set current_level=10 where profile_id=p and skill_slug='animal_handling';
  if not animal_kingdom.animal_skill_prerequisites_met(p,'animal_breeding') then raise exception 'all_parents_denied'; end if;
  if animal_kingdom.animal_skill_prerequisites_met(other_p,'animal_breeding') then raise exception 'borrowed_parent_levels'; end if;
  insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_breeding',1,0);
  begin
    update public.skill_progress set current_level=21 where profile_id=p and skill_slug='animal_breeding';
    raise exception 'above_cap_allowed';
  exception when invalid_parameter_value then null;
  end;
  -- A stale or deactivated ancestor must also prevent writes.
  update public.skill_progress set current_level=4 where profile_id=p and skill_slug='animal_basic_care';
  if animal_kingdom.animal_skill_prerequisites_met(p,'animal_breeding') then raise exception 'ancestor_requirement_ignored'; end if;
  begin
    update public.skill_progress set current_xp=1 where profile_id=p and skill_slug='animal_breeding';
    raise exception 'locked_xp_write_succeeded';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_skill_locked' then raise; end if;
  end;
  update public.skill_progress set current_level=15 where profile_id=p and skill_slug='animal_basic_care';
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  update public.skill_progress set current_level=20 where profile_id=p and skill_slug='animal_breeding';
  if found then raise exception 'client_animal_xp_update_allowed'; end if;
  begin
    insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp) values(p,'animal_basic_care',1,0);
    raise exception 'client_animal_skill_insert_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if not exists(select 1 from public.skill_progress where profile_id=p and skill_slug='animal_breeding' and current_level=1 and current_xp=0) then raise exception 'protected_progress_changed'; end if;
end $test$;
rollback;
