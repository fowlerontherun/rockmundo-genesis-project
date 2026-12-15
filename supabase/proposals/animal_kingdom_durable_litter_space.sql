-- Undeployed durable capacity candidate. No pregnancy start or birth endpoint.
-- Preserve commitments independently of invitations and property deletion.
-- Only a future atomic offspring settlement may release committed capacity.
create table animal_kingdom.pregnancy_space_commitments (
  pregnancy_id uuid primary key references animal_kingdom.pet_pregnancies(id) on delete cascade,
  property_id uuid,
  rental_id uuid,
  reserved_slots integer not null check(reserved_slots between 1 and 32),
  committed_at timestamptz not null default clock_timestamp(),
  check(num_nonnulls(property_id,rental_id)=1)
);
alter table animal_kingdom.pregnancy_space_commitments enable row level security;
revoke all on animal_kingdom.pregnancy_space_commitments from public,anon,authenticated,service_role;

create or replace function animal_kingdom.offspring_space_blockers(p_profile uuid,p_breed text,p_additional_slots integer)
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
  -- Durable commitments count even after invitation expiry or loss of the
  -- original home; no space may be freed merely by changing accommodation.
  select v_used+coalesce(sum(s.reserved_slots),0)::integer into v_used
    from animal_kingdom.pregnancy_space_commitments s
    join animal_kingdom.pet_pregnancies h on h.id=s.pregnancy_id
    where h.owner_profile_id=p_profile;
  if v_used+p_additional_slots>v_review.separate_enclosures then
    blockers:=array_append(blockers,'insufficient_separate_enclosures');
  end if;
  return blockers;
end $space$;
revoke all on function animal_kingdom.offspring_space_blockers(uuid,text,integer) from public,anon,authenticated,service_role;

-- Internal conversion of an already-created lifecycle record, intended for a
-- future single atomic start transaction. Does not create a pregnancy.
-- Caller must be the verified mother's owner; no client EXECUTE grants.
create function animal_kingdom.commit_pregnancy_space(p_actor uuid,p_pregnancy uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog as $commit$
declare
  h animal_kingdom.pet_pregnancies;
  v animal_kingdom.breeding_invitations;
  s animal_kingdom.offspring_space_reservations;
  d animal_kingdom.pregnancy_space_commitments;
  other_slots integer;
  current_time_value timestamptz;
begin
  if not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_actor_required' using errcode='42501'; end if;
  select * into h from animal_kingdom.pet_pregnancies where id=p_pregnancy and owner_profile_id=p_actor;
  if not found then raise exception 'pregnancy_unavailable' using errcode='42501'; end if;
  perform 1 from animal_kingdom.breeding_invitation_control where singleton and enabled for share;
  if not found then raise exception 'breeding_invitations_disabled'; end if;
  perform 1 from animal_kingdom.litter_planning_control where singleton and enabled for share;
  if not found then raise exception 'litter_planning_disabled'; end if;
  select * into v from animal_kingdom.breeding_invitations where id=h.invitation_id;
  if not found then raise exception 'accepted_consent_required'; end if;
  if animal_kingdom.invitation_pair_current(v.sender_profile_id,v.recipient_profile_id,v.sender_pet_id,v.recipient_pet_id) is distinct from true then
    raise exception 'invitation_pair_unavailable';
  end if;
  select * into v from animal_kingdom.breeding_invitations where id=h.invitation_id for update;
  if not found or not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_not_available' using errcode='42501'; end if;
  select * into h from animal_kingdom.pet_pregnancies where id=p_pregnancy and owner_profile_id=p_actor for update;
  if not found or h.completed_game_day is not null or h.invitation_id<>v.id then raise exception 'pregnancy_unavailable'; end if;
  select * into d from animal_kingdom.pregnancy_space_commitments where pregnancy_id=h.id;
  if found then return d.reserved_slots; end if;
  current_time_value:=clock_timestamp();
  if v.state<>'accepted' or v.expires_at<=current_time_value
    or not exists(select 1 from animal_kingdom.breeder_opt_ins where pet_id=v.sender_pet_id and profile_id=v.sender_profile_id)
    or not exists(select 1 from animal_kingdom.breeder_opt_ins where pet_id=v.recipient_pet_id and profile_id=v.recipient_profile_id) then
    raise exception 'accepted_consent_required';
  end if;
  if not ((h.mother_pet_id=v.sender_pet_id and h.father_pet_id=v.recipient_pet_id)
    or (h.mother_pet_id=v.recipient_pet_id and h.father_pet_id=v.sender_pet_id)) then raise exception 'pregnancy_pair_mismatch'; end if;
  select * into s from animal_kingdom.offspring_space_reservations where invitation_id=v.id for update;
  if not found or s.profile_id<>p_actor or s.mother_pet_id<>h.mother_pet_id
    or s.expires_at<=current_time_value or s.reserved_slots<h.expected_offspring then raise exception 'tentative_space_required'; end if;
  select coalesce(sum(reserved_slots),0)::integer into other_slots from animal_kingdom.offspring_space_reservations
    where profile_id=p_actor and invitation_id<>v.id and expires_at>current_time_value;
  if animal_kingdom.offspring_space_blockers(p_actor,h.breed_id,s.reserved_slots+other_slots)
    is distinct from array['breeding_release_locked','offspring_reservation_not_implemented'] then raise exception 'offspring_space_unavailable'; end if;
  if not exists(select 1 from animal_kingdom.breeding_housing_approvals a where a.profile_id=p_actor
    and a.property_id is not distinct from s.property_id and a.rental_id is not distinct from s.rental_id) then
    raise exception 'offspring_reservation_review_required';
  end if;
  if v.expires_at<=clock_timestamp() then raise exception 'accepted_consent_required'; end if;
  insert into animal_kingdom.pregnancy_space_commitments(pregnancy_id,property_id,rental_id,reserved_slots)
    values(h.id,s.property_id,s.rental_id,s.reserved_slots);
  delete from animal_kingdom.offspring_space_reservations where invitation_id=v.id;
  return s.reserved_slots;
end $commit$;
revoke all on function animal_kingdom.commit_pregnancy_space(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function animal_kingdom.reserve_litter_space(p_actor uuid,p_invitation uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog as $reserve$
declare
  v animal_kingdom.breeding_invitations;
  h animal_kingdom.breeding_housing_approvals;
  old_hold animal_kingdom.offspring_space_reservations;
  mother uuid;
  owner_id uuid;
  maximum_slots integer;
  other_slots integer;
  blockers text[];
  at_time timestamptz;
begin
  perform 1 from animal_kingdom.breeding_invitation_control where singleton and enabled for share;
  if not found then raise exception 'breeding_invitations_disabled'; end if;
  perform 1 from animal_kingdom.litter_planning_control where singleton and enabled for share;
  if not found then raise exception 'litter_planning_disabled'; end if;
  if not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_actor_required' using errcode='42501'; end if;
  select * into v from animal_kingdom.breeding_invitations where id=p_invitation;
  if not found or p_actor not in(v.sender_profile_id,v.recipient_profile_id) then raise exception 'invitation_not_available' using errcode='42501'; end if;
  if animal_kingdom.invitation_pair_current(v.sender_profile_id,v.recipient_profile_id,v.sender_pet_id,v.recipient_pet_id) is distinct from true then
    raise exception 'invitation_pair_unavailable';
  end if;
  select * into v from animal_kingdom.breeding_invitations where id=p_invitation for update;
  if not found or not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_not_available' using errcode='42501'; end if;
  if exists(select 1 from animal_kingdom.pet_pregnancies where invitation_id=v.id) then raise exception 'invitation_already_committed'; end if;
  at_time:=clock_timestamp();
  if v.state<>'accepted' or v.expires_at<=at_time then raise exception 'accepted_consent_required'; end if;
  if not exists(select 1 from animal_kingdom.breeder_opt_ins where pet_id=v.sender_pet_id and profile_id=v.sender_profile_id)
    or not exists(select 1 from animal_kingdom.breeder_opt_ins where pet_id=v.recipient_pet_id and profile_id=v.recipient_profile_id) then
    raise exception 'breeder_pair_not_opted_in';
  end if;
  select g.pet_id,p.profile_id into strict mother,owner_id from animal_kingdom.pet_genomes g
    join public.player_pets p on p.id=g.pet_id
    where g.pet_id in(v.sender_pet_id,v.recipient_pet_id) and g.sex='female';
  if owner_id<>p_actor then raise exception 'mother_owner_required' using errcode='42501'; end if;
  select maximum_offspring into strict maximum_slots from animal_kingdom.litter_planning_rules where breed_id='hamster:syrian' for share;
  delete from animal_kingdom.offspring_space_reservations where profile_id=owner_id and expires_at<=at_time;
  select coalesce(sum(reserved_slots),0)::integer into other_slots from animal_kingdom.offspring_space_reservations
    where profile_id=owner_id and invitation_id<>p_invitation;
  blockers:=animal_kingdom.offspring_space_blockers(owner_id,'hamster:syrian',maximum_slots+other_slots);
  if blockers is distinct from array['breeding_release_locked','offspring_reservation_not_implemented'] then
    raise exception 'offspring_space_unavailable';
  end if;
  select * into strict h from animal_kingdom.breeding_housing_approvals where profile_id=owner_id for share;
  select * into old_hold from animal_kingdom.offspring_space_reservations where invitation_id=p_invitation for update;
  if found then
    if old_hold.profile_id<>owner_id or old_hold.mother_pet_id<>mother or old_hold.reserved_slots<>maximum_slots
      or old_hold.property_id is distinct from h.property_id or old_hold.rental_id is distinct from h.rental_id
      or old_hold.expires_at is distinct from v.expires_at then raise exception 'offspring_reservation_review_required'; end if;
    return old_hold.reserved_slots;
  end if;
  if v.expires_at<=clock_timestamp() then raise exception 'accepted_consent_required'; end if;
  insert into animal_kingdom.offspring_space_reservations(invitation_id,profile_id,mother_pet_id,property_id,rental_id,reserved_slots,created_at,expires_at)
    values(p_invitation,owner_id,mother,h.property_id,h.rental_id,maximum_slots,at_time,v.expires_at);
  return maximum_slots;
end $reserve$;
revoke all on function animal_kingdom.reserve_litter_space(uuid,uuid) from public,anon,authenticated,service_role;
