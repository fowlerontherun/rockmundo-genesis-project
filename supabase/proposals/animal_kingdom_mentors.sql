-- Undeployed candidate, after canonical animal skills. All mentors inactive.
do $seed$
begin
  lock table public.education_mentors in share row exclusive mode;
  if (select count(*) from public.skill_definitions where slug in
    ('animal_basic_care','animal_nutrition','animal_behaviour')
    and category='Animal Kingdom' and not is_active and is_hidden)<>3 then
    raise exception 'inactive_animal_skill_catalogue_required';
  end if;
  if exists(select 1 from public.education_mentors where left(focus_skill,7)='animal_') then
    raise exception 'animal_mentors_already_exist';
  end if;
  insert into public.education_mentors
    (name,focus_skill,description,specialty,cost,cooldown_hours,base_xp,difficulty,skill_gain_ratio,
     required_skill_value,attribute_keys,city_id,available_day,discovery_type,is_discoverable,lore_biography,discovery_hint,is_active)
  values
    ('Mara Green','animal_basic_care','A patient companion-care tutor who teaches responsible ownership and everyday welfare.','Basic Animal Care',250,48,80,'beginner',1.0,0,'[]'::jsonb,null,null,'exploration',false,'A fictional animal shelter volunteer and tutor.','Planned: discover through the Education mentor network.',false),
    ('Ellis Brook','animal_nutrition','A simulated nutrition specialist focused on consistent, species-appropriate feeding.','Animal Nutrition',400,48,100,'intermediate',1.0,0,'[]'::jsonb,null,null,'exploration',false,'A fictional companion nutrition educator.','Planned prerequisite: Basic Animal Care level 5.',false),
    ('Rowan Vale','animal_behaviour','A positive-interaction coach who teaches calm handling, enrichment and animal signals.','Animal Behaviour',400,48,100,'intermediate',1.0,0,'[]'::jsonb,null,null,'exploration',false,'A fictional animal behaviour tutor.','Planned prerequisite: Basic Animal Care level 5.',false);
end $seed$;

-- Until canonical mentor reward/eligibility paths are certified, deny any
-- discovery or session writes for animal mentors, including accidental activation.
create function animal_kingdom.guard_animal_mentor_release()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
begin
  if tg_op='UPDATE' then
    if exists(select 1 from public.education_mentors m where m.id=old.mentor_id and left(m.focus_skill,7)='animal_') then
      raise exception 'animal_mentor_release_locked' using errcode='42501';
    end if;
  end if;
  if exists(select 1 from public.education_mentors m where m.id=new.mentor_id and left(m.focus_skill,7)='animal_') then
    raise exception 'animal_mentor_release_locked' using errcode='42501';
  end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.guard_animal_mentor_release() from public,anon,authenticated,service_role;
create trigger animal_mentor_discovery_release_guard before insert or update on public.player_master_discoveries
for each row execute function animal_kingdom.guard_animal_mentor_release();
create trigger animal_mentor_session_release_guard before insert or update on public.player_mentor_sessions
for each row execute function animal_kingdom.guard_animal_mentor_release();
