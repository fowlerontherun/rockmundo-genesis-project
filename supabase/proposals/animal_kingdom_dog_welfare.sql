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

-- Closed by default. A trusted reviewer must establish roles and unrelated
-- ancestry for the specific dogs before the host may invite the other owner.
create table animal_kingdom.dog_pair_reviews (
  mother uuid references public.player_pets(id) on delete cascade,
  father uuid references public.player_pets(id) on delete cascade,
  valid_until timestamptz not null,
  unrelated boolean not null default false,
  primary key(mother,father), check(mother<>father)
);
alter table animal_kingdom.dog_pair_reviews enable row level security;
revoke all on animal_kingdom.dog_pair_reviews from public,anon,authenticated,service_role;

create or replace function animal_kingdom.reviewed_dog_pair(uuid,uuid,uuid,uuid)
returns boolean language sql security invoker set search_path=pg_catalog as $$
  select exists(select 1 from animal_kingdom.dog_pair_reviews r
    join public.player_pets m on m.id=r.mother join public.player_pets f on f.id=r.father
    cross join lateral animal_kingdom.dog_cross_preview(m.breed_id,f.breed_id) d
    where m.profile_id=$1 and f.profile_id=$2 and m.id=$3 and f.id=$4
      and m.memorialized_at is null and f.memorialized_at is null
      and r.unrelated and r.valid_until>clock_timestamp()
      and exists(select 1 from public.pet_species_care_rules where species='dog' and pilot_enabled)
    for share of r);
$$;

-- Provisional maximum of eight spaces. No pregnancy or release authorization.
create function animal_kingdom.reserve_dog_space(p_actor uuid,p_invitation uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog as $$
declare
  v animal_kingdom.breeding_invitations;
  h animal_kingdom.housing_approvals;
  s animal_kingdom.offspring_space_reservations;
  slots constant integer:=8;
  extra integer:=8;
begin
  perform 1 from animal_kingdom.breeding_invitation_control where singleton and enabled for share;
  if not found then raise exception 'breeding_invitations_disabled'; end if;
  perform 1 from animal_kingdom.litter_planning_control where singleton and enabled for share;
  if not found then raise exception 'litter_planning_disabled'; end if;
  select * into v from animal_kingdom.breeding_invitations where id=p_invitation;
  if not found or not animal_kingdom.invitation_actor(p_actor) or v.sender_profile_id<>p_actor then
    raise exception 'dog_host_required' using errcode='42501'; end if;
  perform 1 from public.profiles where id in(v.sender_profile_id,v.recipient_profile_id) order by id for update;
  perform 1 from public.player_pets where id in(v.sender_pet_id,v.recipient_pet_id) order by id for update;
  select * into strict v from animal_kingdom.breeding_invitations where id=p_invitation for update;
  if v.state<>'accepted' or v.expires_at<=clock_timestamp() or v.sender_profile_id<>p_actor
    or not animal_kingdom.invitation_actor(p_actor)
    or not animal_kingdom.reviewed_dog_pair(p_actor,v.recipient_profile_id,v.sender_pet_id,v.recipient_pet_id)
    or not exists(select 1 from animal_kingdom.breeder_opt_ins where profile_id=p_actor and pet_id=v.sender_pet_id)
    or not exists(select 1 from animal_kingdom.breeder_opt_ins where profile_id=v.recipient_profile_id and pet_id=v.recipient_pet_id)
    then raise exception 'dog_consent_required'; end if;
  if exists(select 1 from animal_kingdom.pet_pregnancies where invitation_id=v.id) then raise exception 'invitation_already_committed'; end if;
  delete from animal_kingdom.offspring_space_reservations where profile_id=p_actor and expires_at<=clock_timestamp();
  select * into h from animal_kingdom.housing_approvals where profile_id=p_actor for share;
  select * into s from animal_kingdom.offspring_space_reservations where invitation_id=v.id for update;
  if found then
    if (s.profile_id,s.mother_pet_id,s.property_id,s.rental_id,s.reserved_slots,s.expires_at)
      is distinct from (p_actor,v.sender_pet_id,h.property_id,h.rental_id,slots,v.expires_at)
      then raise exception 'dog_hold_mismatch'; end if;
    -- Recheck nursery approval even on retries. The existing hold already counts.
    extra:=0;
  end if;
  if not exists(select 1 from animal_kingdom.dog_home_reviews where profile_id=p_actor and nursery_approved for share)
    or animal_kingdom.dog_welfare_blockers(p_actor,v.sender_pet_id,extra) is distinct from array['dog_breeding_locked']
    or animal_kingdom.dog_welfare_blockers(v.recipient_profile_id,v.recipient_pet_id,0) is distinct from array['dog_breeding_locked']
    then raise exception 'dog_welfare_review_required'; end if;
  if v.expires_at<=clock_timestamp() then raise exception 'dog_consent_required'; end if;
  if extra>0 then
    insert into animal_kingdom.offspring_space_reservations
      (invitation_id,profile_id,mother_pet_id,property_id,rental_id,reserved_slots,created_at,expires_at)
      values(v.id,p_actor,v.sender_pet_id,h.property_id,h.rental_id,slots,clock_timestamp(),v.expires_at);
  end if;
  return slots;
end $$;
revoke all on function animal_kingdom.reserve_dog_space(uuid,uuid) from public,anon,authenticated,service_role;

-- Fictional pilot values. Separate disabled switch until dog settlement exists.
create table animal_kingdom.dog_pregnancy_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.dog_pregnancy_control default values;
alter table animal_kingdom.dog_pregnancy_control enable row level security;
revoke all on animal_kingdom.dog_pregnancy_control from public,anon,authenticated,service_role;

create function animal_kingdom.start_dog_pregnancy(p_actor uuid,p_invitation uuid)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare
  v animal_kingdom.breeding_invitations;
  hold animal_kingdom.offspring_space_reservations;
  result uuid;
  n integer;
  today integer;
  rate numeric;
  mat text;
  pat text;
  mt text;
  ft text;
begin
  perform 1 from animal_kingdom.dog_pregnancy_control where enabled for share;
  if not found then raise exception 'dog_pregnancy_disabled'; end if;
  perform 1 from animal_kingdom.pregnancy_start_control where enabled for share;
  if not found then raise exception 'pregnancy_start_disabled'; end if;
  select * into v from animal_kingdom.breeding_invitations where id=p_invitation;
  if not found or p_actor is distinct from v.sender_profile_id or not animal_kingdom.invitation_actor(p_actor)
    then raise exception 'dog_host_required' using errcode='42501'; end if;
  perform 1 from public.profiles where id in(v.sender_profile_id,v.recipient_profile_id) order by id for update;
  perform 1 from public.player_pets where id in(v.sender_pet_id,v.recipient_pet_id) order by id for update;
  if not animal_kingdom.invitation_actor(p_actor) then raise exception 'dog_host_required' using errcode='42501'; end if;
  select id into result from animal_kingdom.pet_pregnancies
    where invitation_id=p_invitation and owner_profile_id=p_actor and breed_id='dog:mixed';
  if found then return result; end if;

  perform 1 from animal_kingdom.breeding_invitations where id=p_invitation for update;
  select * into hold from animal_kingdom.offspring_space_reservations where invitation_id=p_invitation for update;
  if not found or hold.expires_at<=clock_timestamp() then raise exception 'dog_hold_required'; end if;
  -- Reuse consent, current review, both welfare checks and exact home matching.
  if animal_kingdom.reserve_dog_space(p_actor,p_invitation) is distinct from hold.reserved_slots
    or hold.expires_at<=clock_timestamp() then raise exception 'dog_hold_required'; end if;
  if animal_kingdom.pet_recovery_blockers(v.sender_pet_id) is distinct from array[]::text[]
    or animal_kingdom.pet_recovery_blockers(v.recipient_pet_id) is distinct from array[]::text[]
    then raise exception 'dog_recovery_required'; end if;
  select real_world_days_per_game_month into strict rate from public.game_calendar_config where is_active for share;
  select (game_year-1)*360+(game_month-1)*30+game_day-1 into strict today from public.rockmundo_game_date_at(now());
  select m.breed_id,f.breed_id,a.trait,b.trait into mat,pat,mt,ft
    from public.player_pets m join public.pet_personalities a on a.pet_id=m.id
    join public.player_pets f on f.id=v.recipient_pet_id join public.pet_personalities b on b.pet_id=f.id
    where m.id=v.sender_pet_id for share of a,b;
  if not found then raise exception 'dog_personality_required'; end if;
  result:=gen_random_uuid();
  n:=1+mod(animal_kingdom.offspring_draw_v1(result,1,'dog:litter-size'),hold.reserved_slots)::integer;
  insert into animal_kingdom.pet_pregnancies(id,invitation_id,mother_pet_id,father_pet_id,owner_profile_id,
    breed_id,calendar_days_per_month,started_game_day,gestation_game_days,recovery_game_days,expected_offspring)
    values(result,p_invitation,v.sender_pet_id,v.recipient_pet_id,p_actor,'dog:mixed',rate,today,63,180,n);
  insert into animal_kingdom.pregnancy_space_commitments(pregnancy_id,property_id,rental_id,reserved_slots)
    values(result,hold.property_id,hold.rental_id,hold.reserved_slots);
  delete from animal_kingdom.offspring_space_reservations where invitation_id=p_invitation;
  perform animal_kingdom.save_dog_litter_v1(result,v.sender_pet_id,v.recipient_pet_id,mat,pat,mt,ft,n);
  return result;
end $$;
revoke all on function animal_kingdom.start_dog_pregnancy(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function animal_kingdom.dog_nursery_ready(p_owner uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare
  capacity integer;
  needed bigint;
begin
  if animal_kingdom.has_approved_housing(p_owner) is distinct from true then return false; end if;
  select b.companion_spaces into capacity
    from animal_kingdom.dog_home_reviews b
    join animal_kingdom.housing_approvals a using(profile_id)
    where b.profile_id=p_owner and b.exercise_space and b.nursery_approved
      and b.property_id is not distinct from a.property_id and b.rental_id is not distinct from a.rental_id
    for share of a,b;
  if not found then return false; end if;
  select (select count(*) from public.player_pets where profile_id=p_owner and memorialized_at is null)
    + (select coalesce(sum(s.reserved_slots),0) from animal_kingdom.pregnancy_space_commitments s
       join animal_kingdom.pet_pregnancies h on h.id=s.pregnancy_id where h.owner_profile_id=p_owner)
    + (select coalesce(sum(reserved_slots),0) from animal_kingdom.offspring_space_reservations
       where profile_id=p_owner and expires_at>clock_timestamp()) into needed;
  return capacity>=needed;
end $$;

create function animal_kingdom.complete_dog_birth(p_id uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog as $$
declare
  h animal_kingdom.pet_pregnancies;
  owner_id uuid;
  today integer;
  n integer;
  rate numeric;
  slots integer;
begin
  select owner_profile_id into strict owner_id from animal_kingdom.pet_pregnancies where id=p_id;
  perform 1 from public.profiles where id=owner_id and deleted_at is null and died_at is null for update;
  if not found then raise exception 'birth_owner_unavailable'; end if;
  select * into strict h from animal_kingdom.pet_pregnancies
    where id=p_id and owner_profile_id=owner_id for update;
  if h.breed_id<>'dog:mixed' then raise exception 'species_birth_unavailable'; end if;
  if h.completed_game_day is not null then return h.expected_offspring; end if;
  select real_world_days_per_game_month into strict rate from public.game_calendar_config where is_active for share;
  if rate is distinct from h.calendar_days_per_month then raise exception 'birth_calendar_changed'; end if;
  select (game_year-1)*360+(game_month-1)*30+game_day-1 into strict today
    from public.rockmundo_game_date_at(now());
  if today is null or today<h.due_game_day then raise exception 'birth_not_due'; end if;
  perform 1 from public.player_pets where id=h.mother_pet_id and profile_id=owner_id
    and memorialized_at is null and exists(
      select 1 from animal_kingdom.dog_litter_plans d where d.litter_id=p_id
        and d.mother_id=h.mother_pet_id and d.father_id=h.father_pet_id
        and d.mother_breed=player_pets.breed_id and d.litter_size=h.expected_offspring)
    for update;
  if not found then raise exception 'birth_mother_unavailable'; end if;

  -- Remove the hold inside this transaction to avoid double counting it.
  -- Any exception restores the hold and rolls back every sibling.
  delete from animal_kingdom.pregnancy_space_commitments where pregnancy_id=p_id
    returning reserved_slots into slots;
  if slots is null or slots<h.expected_offspring then raise exception 'birth_commitment_invalid'; end if;

  -- Puppy UUID links each owned animal to its immutable ancestry and portrait.
  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id,
    birth_game_day_index,birth_calendar_days_per_month)
    select puppy_id,owner_id,h.breed_id,'Puppy '||ordinal,'Puppy '||ordinal,gen_random_uuid(),
      h.due_game_day,rate from animal_kingdom.puppy_plans
    where litter_id=p_id and ordinal between 1 and h.expected_offspring order by ordinal;
  get diagnostics n=row_count;
  if n<>h.expected_offspring then raise exception 'birth_plan_incomplete'; end if;
  insert into public.pet_personalities(pet_id,trait)
    select puppy_id,trait from animal_kingdom.puppy_plans where litter_id=p_id;
  insert into animal_kingdom.pet_lifetimes(pet_id,lifespan_game_days)
    select puppy_id,lifespan_game_days from animal_kingdom.puppy_plans where litter_id=p_id;
  if not animal_kingdom.dog_nursery_ready(owner_id) then
    insert into animal_kingdom.emergency_boarding(pet_id,nursery)
      select puppy_id,true from animal_kingdom.puppy_plans where litter_id=p_id;
  end if;
  update animal_kingdom.pet_pregnancies set completed_game_day=h.due_game_day where id=p_id;
  return n;
end $$;
revoke all on function animal_kingdom.complete_dog_birth(uuid) from public,anon,authenticated,service_role;

-- Search only opted-in pets. The server resolves the recipient character.
create function public.pet_partner_options(p_profile uuid,p_pet uuid,p_after uuid default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare
  available boolean;
  listed boolean;
  matches jsonb:='[]';
begin
  if not animal_kingdom.invitation_actor(p_profile) then raise exception 'active_profile_required' using errcode='42501'; end if;
  select c.enabled and (a.breed_id='hamster:syrian' or
    (b.species='dog' and a.breed_id<>'dog:mixed' and r.pilot_enabled)),
    exists(select 1 from animal_kingdom.breeder_opt_ins o where o.pet_id=p_pet and o.profile_id=p_profile)
    into strict available,listed
    from public.player_pets a join public.pet_breeds b on b.id=a.breed_id
    join public.pet_species_care_rules r on r.species=b.species
    cross join animal_kingdom.breeding_invitation_control c
    where a.id=p_pet and a.profile_id=p_profile and a.memorialized_at is null;
  if available and listed then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into matches from (
      select b.id,b.name,breed.name as breed,exists(
        select 1 from animal_kingdom.breeding_invitations i where i.state in ('pending','accepted')
          and i.expires_at>now() and least(i.sender_pet_id,i.recipient_pet_id)=least(p_pet,b.id)
          and greatest(i.sender_pet_id,i.recipient_pet_id)=greatest(p_pet,b.id)) as invited
      from (
        select d.pet_id from animal_kingdom.discover_breeders(p_profile,p_pet,p_after,21) d
        union all
        select v.father from animal_kingdom.dog_pair_reviews v
          join public.player_pets m on m.id=v.mother join public.player_pets f on f.id=v.father
          join animal_kingdom.breeder_opt_ins o on o.pet_id=f.id and o.profile_id=f.profile_id
          join public.profiles u on u.id=f.profile_id
          cross join lateral animal_kingdom.dog_cross_preview(m.breed_id,f.breed_id) pair
          where v.mother=p_pet and v.unrelated and v.valid_until>now() and f.memorialized_at is null
            and u.is_active and u.deleted_at is null and u.died_at is null and u.id<>p_profile
            and (p_after is null or f.id>p_after)
      ) candidates join public.player_pets b on b.id=candidates.pet_id
      join public.pet_breeds breed on breed.id=b.breed_id order by b.id limit 21
    ) x;
  end if;
  return jsonb_build_object('available',available,'listed',listed,'matches',matches);
end $$;

create function public.set_pet_listing(p_profile uuid,p_pet uuid,p_enabled boolean)
returns boolean language sql security definer set search_path=pg_catalog as $$
  select animal_kingdom.set_breeder_opt_in(p_profile,p_pet,p_enabled);
$$;

create function public.send_pet_invitation(p_profile uuid,p_pet uuid,p_partner uuid,p_request uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog as $$
declare
  recipient uuid;
begin
  if not animal_kingdom.invitation_actor(p_profile) then raise exception 'active_profile_required' using errcode='42501'; end if;
  select profile_id into recipient from animal_kingdom.breeder_opt_ins where pet_id=p_partner;
  if recipient is null then raise exception 'invitation_pair_unavailable'; end if;
  return animal_kingdom.create_breeding_invitation(p_profile,recipient,p_pet,p_partner,p_request);
end $$;
revoke all on function public.pet_partner_options(uuid,uuid,uuid),public.set_pet_listing(uuid,uuid,boolean),
  public.send_pet_invitation(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.pet_partner_options(uuid,uuid,uuid),public.set_pet_listing(uuid,uuid,boolean),
  public.send_pet_invitation(uuid,uuid,uuid,uuid) to authenticated;
