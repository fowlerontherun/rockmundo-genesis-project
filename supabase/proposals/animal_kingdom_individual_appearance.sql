-- Appearance candidate, applied after lifecycle sweep on disposable databases.
-- Cosmetic variant only, not a genetic model; one stable assignment per pet.
create table public.pet_appearances (
  pet_id uuid primary key references public.player_pets(id) on delete cascade,
  variant_id text not null check(variant_id in ('golden','cream','cinnamon','black','golden-banded','cream-banded')),
  artwork_version integer not null default 1 check(artwork_version=1)
);
alter table public.pet_appearances enable row level security;
revoke all on public.pet_appearances from public,anon,authenticated,service_role;
grant select on public.pet_appearances to authenticated;
create policy pet_appearance_active_owner_read on public.pet_appearances for select to authenticated
using (exists(select 1 from public.player_pets pp where pp.id=pet_id));
-- The existing player_pets RLS determines visibility, including memorials.

-- Versioned deterministic distribution for gameplay, not real breed frequency.
-- Derive from server-assigned UUID, never name, request ID or player input.
create function animal_kingdom.syrian_appearance_v1(p_pet_id uuid)
returns text language sql immutable strict security invoker set search_path=pg_catalog as $variant$
  select case
    when bucket<40 then 'golden'
    when bucket<60 then 'cream'
    when bucket<75 then 'cinnamon'
    when bucket<85 then 'black'
    when bucket<95 then 'golden-banded'
    else 'cream-banded'
  end from (select mod(('x'||substr(md5('rockmundo:appearance:v1:'||p_pet_id::text),1,8))::bit(32)::bigint,100) as bucket) s;
$variant$;
revoke all on function animal_kingdom.syrian_appearance_v1(uuid) from public,anon,authenticated,service_role;

create function animal_kingdom.initialize_pet_appearance()
returns trigger language plpgsql security definer set search_path=pg_catalog as $appearance$
begin
  if new.breed_id='hamster:syrian' then
    insert into public.pet_appearances(pet_id,variant_id)
    values(new.id,animal_kingdom.syrian_appearance_v1(new.id))
    on conflict(pet_id) do nothing;
  end if;
  return new;
end $appearance$;
revoke all on function animal_kingdom.initialize_pet_appearance() from public,anon,authenticated,service_role;
create trigger initialize_pet_appearance after insert on public.player_pets
for each row execute function animal_kingdom.initialize_pet_appearance();

-- Backfill without changing ownership or immutable memorial rows.
insert into public.pet_appearances(pet_id,variant_id)
select id,animal_kingdom.syrian_appearance_v1(id) from public.player_pets
where breed_id='hamster:syrian' on conflict(pet_id) do nothing;

create function animal_kingdom.protect_pet_appearance()
returns trigger language plpgsql set search_path=pg_catalog as $immutable$
begin
  if new is distinct from old then raise exception 'pet_appearance_immutable'; end if;
  return new;
end $immutable$;
revoke all on function animal_kingdom.protect_pet_appearance() from public,anon,authenticated,service_role;
create trigger protect_pet_appearance before update on public.pet_appearances
for each row execute function animal_kingdom.protect_pet_appearance();
