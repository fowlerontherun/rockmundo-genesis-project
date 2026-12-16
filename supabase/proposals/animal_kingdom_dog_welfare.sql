-- Private fictional gameplay checks. No authorization, reservation or adoption.
create table animal_kingdom.dog_home_reviews (
  profile_id uuid primary key references public.profiles on delete cascade,
  property_id uuid references public.player_properties(id) on delete cascade,
  rental_id uuid references public.player_rentals(id) on delete cascade,
  companion_spaces integer not null check(companion_spaces between 1 and 64),
  nursery_approved boolean not null default false,
  exercise_space boolean not null default false,
  check(num_nonnulls(property_id,rental_id)=1)
);
alter table animal_kingdom.dog_home_reviews enable row level security;
revoke all on animal_kingdom.dog_home_reviews from public,anon,authenticated,service_role;

-- Zero additional puppies for the non-host parent. Count all living companions,
-- including boarded pets, plus outstanding reservations and commitments.
create function animal_kingdom.dog_welfare_blockers(p_owner uuid,p_dog uuid,p_puppies integer)
returns text[] language plpgsql security invoker set search_path=pg_catalog as $$
declare
  dog public.player_pets;
  rule public.pet_species_care_rules;
  home animal_kingdom.dog_home_reviews;
  blocks text[]:=array['dog_breeding_locked'];
  needed bigint;
  rate numeric;
  today integer;
begin
  if p_puppies is null or p_puppies not between 0 and 32 then return blocks||array['invalid_litter_size']; end if;
  perform 1 from public.profiles where id=p_owner and is_active and deleted_at is null and died_at is null for share;
  if not found then return blocks||array['owner_unavailable']; end if;
  select pp.* into dog from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
    where pp.id=p_dog and pp.profile_id=p_owner and pp.memorialized_at is null and b.species='dog' for share of pp;
  if not found then return blocks||array['dog_unavailable']; end if;
  select * into rule from public.pet_species_care_rules where species='dog' for share;
  if rule.pilot_enabled is distinct from true then blocks:=blocks||array['dog_care_disabled']; end if;
  if exists(select 1 from animal_kingdom.emergency_boarding where pet_id=p_dog and returned_at is null)
    then blocks:=blocks||array['temporary_boarding']; end if;
  if dog.last_fed_at is null or dog.last_fed_at not between now()-make_interval(hours=>rule.feed_hours) and now()
    then blocks:=blocks||array['recent_feeding_required']; end if;
  if dog.last_wellness_check_at is null or dog.last_wellness_check_at not between now()-interval '24 hours' and now()
    then blocks:=blocks||array['recent_wellness_check_required']; end if;
  if dog.last_played_at is null or dog.last_played_at not between now()-make_interval(hours=>rule.play_hours) and now()
    then blocks:=blocks||array['recent_exercise_required']; end if;
  if public.pet_recovered_energy(dog.energy_after_play,dog.last_played_at,now(),rule.energy_recovery_per_hour)<rule.play_energy_cost
    then blocks:=blocks||array['rest_required']; end if;
  select min(real_world_days_per_game_month) into rate from public.game_calendar_config where is_active having count(*)=1;
  if rate is null or rate<1 or dog.birth_calendar_days_per_month is distinct from rate or dog.birth_game_day_index is null then
    blocks:=blocks||array['calendar_review_required'];
  else
    select (game_year-1)*360+(game_month-1)*30+game_day-1 into strict today from public.rockmundo_game_date_at(now());
    if today is null or today-dog.birth_game_day_index not between 720 and 2520 then blocks:=blocks||array['age_outside_window']; end if;
  end if;
  if animal_kingdom.has_approved_housing(p_owner) is distinct from true then return blocks||array['housing_unavailable']; end if;
  select d.* into home from animal_kingdom.dog_home_reviews d join animal_kingdom.housing_approvals a using(profile_id)
    where d.profile_id=p_owner and d.property_id is not distinct from a.property_id
      and d.rental_id is not distinct from a.rental_id for share of d,a;
  if not found then return blocks||array['dog_home_review_required']; end if;
  if not home.exercise_space then blocks:=blocks||array['exercise_space_required']; end if;
  if p_puppies>0 and not home.nursery_approved then blocks:=blocks||array['nursery_review_required']; end if;
  select p_puppies+(select count(*) from public.player_pets where profile_id=p_owner and memorialized_at is null)
    +(select coalesce(sum(reserved_slots),0) from animal_kingdom.offspring_space_reservations
      where profile_id=p_owner and expires_at>clock_timestamp())
    +(select coalesce(sum(s.reserved_slots),0) from animal_kingdom.pregnancy_space_commitments s
      join animal_kingdom.pet_pregnancies h on h.id=s.pregnancy_id where h.owner_profile_id=p_owner) into needed;
  if needed>home.companion_spaces then blocks:=blocks||array['insufficient_companion_spaces']; end if;
  return blocks;
end $$;
revoke all on function animal_kingdom.dog_welfare_blockers(uuid,uuid,integer) from public,anon,authenticated,service_role;
