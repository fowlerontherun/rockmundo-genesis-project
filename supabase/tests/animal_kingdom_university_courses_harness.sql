-- Disposable full-schema test only. All changes roll back.
begin;
do $test$
declare
  u uuid:='a1100000-0000-4000-8000-000000000001';
  p uuid;
  c public.university_courses;
  v_cash numeric;
begin
  select id,cash into strict p,v_cash from public.profiles where user_id=u and is_active and deleted_at is null and died_at is null;
  if (select count(*) from public.university_courses where left(skill_slug,7)='animal_' and is_active=false)=0
     or (select count(*) from public.university_courses where left(skill_slug,7)='animal_')<>3
     or exists(select 1 from public.university_courses where left(skill_slug,7)='animal_' and is_active is distinct from false) then
    raise exception 'animal_course_catalogue_invalid';
  end if;
  select * into strict c from public.university_courses where skill_slug='animal_basic_care';
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  begin
    insert into public.player_university_enrollments(user_id,profile_id,university_id,course_id,scheduled_end_date,payment_amount,status)
      values(u,p,c.university_id,c.id,now()+interval '3 days',0,'enrolled');
    raise exception 'direct_animal_enrolment_succeeded';
  exception when insufficient_privilege then null;
  end;
  reset role;
  -- Even a privileged server path must not bypass the release lock.
  update public.university_courses set is_active=true where id=c.id;
  begin
    insert into public.player_university_enrollments(user_id,profile_id,university_id,course_id,scheduled_end_date,payment_amount,status)
      values(u,p,c.university_id,c.id,now()+interval '3 days',0,'enrolled');
    raise exception 'active_animal_course_bypassed_release';
  exception when insufficient_privilege then
    if sqlerrm<>'animal_course_release_locked' then raise; end if;
  end;
  if exists(select 1 from public.player_university_enrollments e join public.university_courses c on c.id=e.course_id where left(c.skill_slug,7)='animal_')
    or exists(select 1 from public.skill_progress where profile_id=p and left(skill_slug::text,7)='animal_')
    or (select cash from public.profiles where id=p) is distinct from v_cash then raise exception 'course_test_changed_player_state'; end if;
end $test$;
rollback;
