-- Undeployed full-schema candidate. No student enrolments, tuition or XP.
-- Use one existing university for the initial pilot, not a new economy.
do $seed$
declare
  v_university uuid;
begin
  lock table public.university_courses in share row exclusive mode;
  if (select count(*) from public.skill_definitions where slug in
    ('animal_basic_care','animal_nutrition','animal_behaviour')
    and category='Animal Kingdom' and not is_active and is_hidden)<>3 then
    raise exception 'inactive_animal_skill_catalogue_required';
  end if;
  if exists(select 1 from public.university_courses where left(skill_slug,7)='animal_') then
    raise exception 'animal_courses_already_exist';
  end if;
  select id into strict v_university from public.universities
    order by case when name='Rockmundo School Of Rock' then 0 else 1 end,
      prestige desc nulls last,quality_of_learning desc nulls last,id limit 1;

  insert into public.university_courses
    (university_id,skill_slug,name,description,base_price,base_duration_days,
     xp_per_day_min,xp_per_day_max,required_skill_level,is_active,class_start_hour,class_end_hour,max_enrollments)
  values
    (v_university,'animal_basic_care','Introduction to Animal Care',
      'Simulated responsible pet ownership, daily welfare, enrichment and suitable accommodation.',600,3,100,160,0,false,10,12,20),
    (v_university,'animal_nutrition','Companion Animal Nutrition',
      'Species-appropriate feeding routines, nutrition and simulated welfare monitoring. Planned prerequisite: Basic Animal Care level 5.',900,4,120,180,0,false,10,12,20),
    (v_university,'animal_behaviour','Understanding Animal Behaviour',
      'Animal signals, patient positive interactions and safe enrichment. Planned prerequisite: Basic Animal Care level 5.',900,4,120,180,0,false,10,12,20);
end $seed$;

-- Existing direct enrolment policies and generic definer paths cannot be
-- relied on to enforce the new graph. Keep every animal course closed even
-- if someone accidentally changes is_active. A later certified migration
-- must replace this release guard with full enrolment/attendance validation.
create function animal_kingdom.guard_animal_course_enrolment()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
  if tg_op='UPDATE' then
    if exists(select 1 from public.university_courses c where c.id=old.course_id and left(c.skill_slug,7)='animal_') then
      raise exception 'animal_course_release_locked' using errcode='42501';
    end if;
  end if;
  if exists(select 1 from public.university_courses c where c.id=new.course_id and left(c.skill_slug,7)='animal_') then
    raise exception 'animal_course_release_locked' using errcode='42501';
  end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.guard_animal_course_enrolment() from public,anon,authenticated,service_role;
create trigger animal_course_enrolment_release_guard
before insert or update on public.player_university_enrollments
for each row execute function animal_kingdom.guard_animal_course_enrolment();
