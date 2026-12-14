-- Undeployed full-schema candidate. All books remain inactive.
do $seed$
begin
  lock table public.skill_books in share row exclusive mode;
  if (select count(*) from public.skill_definitions where slug in
    ('animal_basic_care','animal_nutrition','animal_behaviour')
    and category='Animal Kingdom' and not is_active and is_hidden)<>3 then
    raise exception 'inactive_animal_skill_catalogue_required';
  end if;
  if exists(select 1 from public.skill_books where left(skill_slug,7)='animal_') then
    raise exception 'animal_books_already_exist';
  end if;
  insert into public.skill_books
    (title,author,description,skill_slug,skill_percentage_gain,base_reading_days,
     required_skill_level,price,is_active,category,daily_reading_time)
  values
    ('Your First Companion','RockMundo Animal Press','An in-game introduction to responsible ownership, daily routines and safe accommodation.','animal_basic_care',0.08,2,0,60,false,'Animal Kingdom',30),
    ('Everyday Animal Welfare','RockMundo Animal Press','Develop consistent care habits, enrichment and welfare observation.','animal_basic_care',0.10,3,0,90,false,'Animal Kingdom',30),
    ('The Companion Feeding Handbook','RockMundo Animal Press','Explore species-appropriate feeding routines in the simulation. Planned prerequisite: Basic Animal Care level 5.','animal_nutrition',0.08,2,0,75,false,'Animal Kingdom',30),
    ('Nutrition and Healthy Habits','RockMundo Animal Press','Study simulated dietary needs, feeding records and welfare. Planned prerequisite: Basic Animal Care level 5.','animal_nutrition',0.10,3,0,110,false,'Animal Kingdom',30),
    ('Understanding Your Companion','RockMundo Animal Press','Recognise behaviour signals, calm interactions and enrichment. Planned prerequisite: Basic Animal Care level 5.','animal_behaviour',0.08,2,0,75,false,'Animal Kingdom',30),
    ('Positive Training Foundations','RockMundo Animal Press','Learn patient, reward-based interaction in the game. Planned prerequisite: Basic Animal Care level 5.','animal_behaviour',0.10,3,0,110,false,'Animal Kingdom',30);
end $seed$;

-- Lock both current and legacy ownership/reading paths even if an admin
-- accidentally toggles a book active. No changes to other books.
-- JSON field inspection keeps the historic legacy book_id/skill_book_id
-- compatibility shape explicit without assuming both columns exist.
create function animal_kingdom.guard_animal_book_release()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
declare
  v_new jsonb:=to_jsonb(new);
  v_old jsonb;
begin
  if tg_op='UPDATE' then v_old:=to_jsonb(old); end if;
  if exists(select 1 from public.skill_books b
    where left(b.skill_slug,7)='animal_'
      and b.id::text in (v_new->>'book_id',v_new->>'skill_book_id',v_old->>'book_id',v_old->>'skill_book_id'))
    or left(coalesce(v_new->>'skill_focus',''),7)='animal_'
    or left(coalesce(v_old->>'skill_focus',''),7)='animal_' then
    raise exception 'animal_book_release_locked' using errcode='42501';
  end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.guard_animal_book_release() from public,anon,authenticated,service_role;
create trigger animal_book_purchase_release_guard before insert or update on public.player_book_purchases
for each row execute function animal_kingdom.guard_animal_book_release();
create trigger animal_book_reading_release_guard before insert or update on public.player_book_reading_sessions
for each row execute function animal_kingdom.guard_animal_book_release();
create trigger animal_legacy_book_release_guard before insert or update on public.player_skill_books
for each row execute function animal_kingdom.guard_animal_book_release();
