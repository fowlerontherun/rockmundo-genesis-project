-- Fictional game balance; no reproduction or changes to ordinary adoption.
create table animal_kingdom.litter_planning_rules (
  breed_id text primary key references public.pet_breeds(id),
  minimum_offspring integer not null check(minimum_offspring>=1),
  maximum_offspring integer not null check(maximum_offspring between minimum_offspring and 32)
);
insert into animal_kingdom.litter_planning_rules values('hamster:syrian',2,6);
alter table animal_kingdom.litter_planning_rules enable row level security;
revoke all on animal_kingdom.litter_planning_rules from public,anon,authenticated,service_role;

create table animal_kingdom.litter_planning_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.litter_planning_control(singleton) values(true);
alter table animal_kingdom.litter_planning_control enable row level security;
revoke all on animal_kingdom.litter_planning_control from public,anon,authenticated,service_role;

create table animal_kingdom.offspring_space_reservations (
  invitation_id uuid primary key references animal_kingdom.breeding_invitations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  mother_pet_id uuid not null references public.player_pets(id) on delete cascade,
  property_id uuid references public.player_properties(id) on delete cascade,
  rental_id uuid references public.player_rentals(id) on delete cascade,
  reserved_slots integer not null check(reserved_slots between 1 and 32),
  created_at timestamptz not null,
  expires_at timestamptz not null,
  check(num_nonnulls(property_id,rental_id)=1),
  check(expires_at>created_at)
);
alter table animal_kingdom.offspring_space_reservations enable row level security;
revoke all on animal_kingdom.offspring_space_reservations from public,anon,authenticated,service_role;
create index offspring_space_profile_idx on animal_kingdom.offspring_space_reservations(profile_id,expires_at);

create function animal_kingdom.release_withdrawn_offspring_space()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $release$
begin
  if new.state not in ('pending','accepted') then
    delete from animal_kingdom.offspring_space_reservations where invitation_id=new.id;
  end if;
  return new;
end $release$;
revoke all on function animal_kingdom.release_withdrawn_offspring_space() from public,anon,authenticated,service_role;
create trigger release_withdrawn_offspring_space after update of state on animal_kingdom.breeding_invitations
for each row execute function animal_kingdom.release_withdrawn_offspring_space();

-- Internal tentative hold only. All caller-provided identifiers are verified.
-- Lock profiles and pets through the existing ordered pair helper.
create function animal_kingdom.reserve_litter_space(p_actor uuid,p_invitation uuid)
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
