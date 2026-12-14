-- Disposable full-schema verification only. All fixture changes roll back.
begin;
do $test$
declare
  u uuid:='a1100000-0000-4000-8000-000000000001';
  p uuid;
  m public.education_mentors;
  v_cash numeric;
  v_xp numeric;
begin
  select id,cash,experience into strict p,v_cash,v_xp from public.profiles
    where user_id=u and is_active and deleted_at is null and died_at is null;
  if (select count(*) from public.education_mentors where left(focus_skill,7)='animal_' and not is_active and not is_discoverable)<>3
    or exists(select 1 from public.education_mentors where left(focus_skill,7)='animal_' and (is_active is distinct from false or is_discoverable is distinct from false)) then
    raise exception 'animal_mentor_catalogue_invalid';
  end if;
  select * into strict m from public.education_mentors where focus_skill='animal_basic_care';
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  begin
    insert into public.player_master_discoveries(profile_id,mentor_id,discovery_method)
      values(p,m.id,'exploration');
    raise exception 'direct_animal_discovery_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  update public.education_mentors set is_active=true,is_discoverable=true where id=m.id;
  set local role authenticated;
  begin
    perform public.discover_master(p,m.id,'exploration','{}'::jsonb);
    raise exception 'atomic_animal_discovery_allowed';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_mentor_release_locked' then raise; end if;
  end;
  reset role;
  begin
    insert into public.player_mentor_sessions(user_id,profile_id,mentor_id,xp_earned,skill_value_gained,attribute_gains)
      values(u,p,m.id,80,80,'{}'::jsonb);
    raise exception 'animal_session_allowed';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_mentor_release_locked' then raise; end if;
  end;
  if exists(select 1 from public.player_master_discoveries where mentor_id=m.id)
    or exists(select 1 from public.player_mentor_sessions where mentor_id=m.id)
    or exists(select 1 from public.skill_progress where profile_id=p and left(skill_slug::text,7)='animal_')
    or (select cash from public.profiles where id=p) is distinct from v_cash
    or (select experience from public.profiles where id=p) is distinct from v_xp then
    raise exception 'mentor_release_test_changed_player_state';
  end if;
end $test$;
rollback;
