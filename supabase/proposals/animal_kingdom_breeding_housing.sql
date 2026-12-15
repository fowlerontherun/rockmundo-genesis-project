-- Undeployed breeding accommodation candidate. Never increases adoption capacity.
-- Separate, reviewed nursery and individual enclosures; no shared Syrian housing.
-- No automatic approval, litter allocation, reservation or reproduction.
create table animal_kingdom.breeding_housing_approvals (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  property_id uuid references public.player_properties(id) on delete cascade,
  rental_id uuid references public.player_rentals(id) on delete cascade,
  breed_id text not null references public.pet_breeds(id) check(breed_id='hamster:syrian'),
  separate_enclosures integer not null check(separate_enclosures between 1 and 32),
  nursery_approved boolean not null default false,
  reviewed_at timestamptz not null default clock_timestamp(),
  check(num_nonnulls(property_id,rental_id)=1)
);
alter table animal_kingdom.breeding_housing_approvals enable row level security;
revoke all on animal_kingdom.breeding_housing_approvals from public,anon,authenticated,service_role;

-- Internal diagnostic only. p_additional_slots must eventually be derived from
-- a server-owned litter plan. It is NOT a reservation or an approval to breed.
-- Count every living pet, including boarded pets, to preserve return space.
create function animal_kingdom.offspring_space_blockers(p_profile uuid,p_breed text,p_additional_slots integer)
returns text[] language plpgsql security invoker set search_path=pg_catalog as $space$
declare
  v_review animal_kingdom.breeding_housing_approvals;
  v_home animal_kingdom.housing_approvals;
  v_used integer;
  blockers text[]:=array['breeding_release_locked','offspring_reservation_not_implemented']::text[];
begin
  if p_additional_slots is null or p_additional_slots not between 1 and 32 then
    return array_append(blockers,'invalid_offspring_slot_count');
  end if;
  if p_breed is distinct from 'hamster:syrian' then return array_append(blockers,'breed_housing_unverified'); end if;
  perform 1 from public.profiles where id=p_profile and is_active is true and deleted_at is null and died_at is null for update;
  if not found then return array_append(blockers,'owner_unavailable'); end if;
  if animal_kingdom.has_approved_housing(p_profile) is distinct from true then
    return array_append(blockers,'ordinary_housing_unavailable');
  end if;
  select * into strict v_home from animal_kingdom.housing_approvals where profile_id=p_profile for share;
  select * into v_review from animal_kingdom.breeding_housing_approvals where profile_id=p_profile for share;
  if not found or v_review.breed_id is distinct from p_breed
    or v_review.property_id is distinct from v_home.property_id
    or v_review.rental_id is distinct from v_home.rental_id then
    return array_append(blockers,'breeding_housing_review_required');
  end if;
  if not v_review.nursery_approved then blockers:=array_append(blockers,'nursery_review_required'); end if;
  select count(*)::integer into v_used from public.player_pets where profile_id=p_profile and memorialized_at is null;
  if v_used+p_additional_slots>v_review.separate_enclosures then
    blockers:=array_append(blockers,'insufficient_separate_enclosures');
  end if;
  return blockers;
end $space$;
revoke all on function animal_kingdom.offspring_space_blockers(uuid,text,integer) from public,anon,authenticated,service_role;
