-- Undeployed Syrian pilot candidate. Personality is descriptive, not a genetic
-- prediction or a welfare/skill modifier. Assignment never uses player input.
create table public.pet_personalities (
  pet_id uuid primary key references public.player_pets(id) on delete cascade,
  trait text not null check(trait in ('playful','curious','shy','affectionate','independent','energetic','calm')),
  assignment_version integer not null default 1 check(assignment_version=1)
);
alter table public.pet_personalities enable row level security;
revoke all on public.pet_personalities from public,anon,authenticated,service_role;
grant select on public.pet_personalities to authenticated;
create policy pet_personality_active_owner_read on public.pet_personalities for select to authenticated
using (exists(select 1 from public.player_pets pp where pp.id=pet_id));

-- Equal-weight provisional gameplay distribution, not real animal behaviour statistics.
-- Separate hash namespace from coats and lifespans; immutable per server pet UUID.
create function animal_kingdom.syrian_personality_v1(p_pet_id uuid)
returns text language sql immutable strict security invoker set search_path=pg_catalog as $trait$
  select (array['playful','curious','shy','affectionate','independent','energetic','calm']::text[])[
    1+mod(('x'||substr(md5('rockmundo:personality:v1:'||p_pet_id::text),1,8))::bit(32)::bigint,7)::integer
  ];
$trait$;
revoke all on function animal_kingdom.syrian_personality_v1(uuid) from public,anon,authenticated,service_role;

create function animal_kingdom.initialize_pet_personality()
returns trigger language plpgsql security definer set search_path=pg_catalog as $trait$
begin
  if new.breed_id='hamster:syrian' then
    insert into public.pet_personalities(pet_id,trait)
    values(new.id,animal_kingdom.syrian_personality_v1(new.id))
    on conflict(pet_id) do nothing;
  end if;
  return new;
end $trait$;
revoke all on function animal_kingdom.initialize_pet_personality() from public,anon,authenticated,service_role;
create trigger initialize_pet_personality after insert on public.player_pets
for each row execute function animal_kingdom.initialize_pet_personality();
insert into public.pet_personalities(pet_id,trait)
select id,animal_kingdom.syrian_personality_v1(id) from public.player_pets
where breed_id='hamster:syrian' on conflict(pet_id) do nothing;

create function animal_kingdom.protect_pet_personality()
returns trigger language plpgsql set search_path=pg_catalog as $trait$
begin
  if new is distinct from old then raise exception 'pet_personality_immutable'; end if;
  return new;
end $trait$;
revoke all on function animal_kingdom.protect_pet_personality() from public,anon,authenticated,service_role;
create trigger protect_pet_personality before update on public.pet_personalities
for each row execute function animal_kingdom.protect_pet_personality();
