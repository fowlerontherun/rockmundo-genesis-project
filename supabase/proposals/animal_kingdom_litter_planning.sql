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
