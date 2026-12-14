-- Phase 1B migration candidate. NOT in migration directory: validate on isolated
-- database, generate version with CLI, and enable only after housing/care/UI gates.
create schema animal_kingdom;
revoke all on schema animal_kingdom from public, anon, authenticated;
grant usage on schema animal_kingdom to authenticated;

create table public.pet_breeds (
  id text primary key,
  species text not null check (species in ('dog','cat','rabbit','guinea-pig','hamster')),
  name text not null,
  lifespan_min_years numeric not null check (lifespan_min_years > 0),
  lifespan_max_years numeric not null check (lifespan_max_years >= lifespan_min_years),
  adoption_enabled boolean not null default false,
  check (id like species || ':%')
);
insert into public.pet_breeds(id,species,name,lifespan_min_years,lifespan_max_years) values
  ('dog:labrador','dog','Labrador Retriever',10,13),
  ('dog:golden-retriever','dog','Golden Retriever',10,13),
  ('dog:border-collie','dog','Border Collie',12,15),
  ('dog:beagle','dog','Beagle',12,15),
  ('dog:poodle','dog','Poodle',12,15),
  ('dog:greyhound','dog','Greyhound',10,14),
  ('dog:whippet','dog','Whippet',12,15),
  ('dog:cocker-spaniel','dog','Cocker Spaniel',12,15),
  ('dog:springer-spaniel','dog','English Springer Spaniel',12,14),
  ('dog:jack-russell','dog','Jack Russell Terrier',13,16),
  ('dog:german-shepherd','dog','German Shepherd',9,13),
  ('dog:great-dane','dog','Great Dane',8,10),
  ('dog:bernese','dog','Bernese Mountain Dog',7,10),
  ('dog:chihuahua','dog','Chihuahua',12,16),
  ('dog:shetland-sheepdog','dog','Shetland Sheepdog',12,14),
  ('dog:bichon','dog','Bichon Frise',12,15),
  ('dog:papillon','dog','Papillon',13,16),
  ('dog:dalmatian','dog','Dalmatian',11,14),
  ('dog:samoyed','dog','Samoyed',12,14),
  ('dog:mixed','dog','Mixed-breed Dog',10,15),
  ('cat:domestic-shorthair','cat','Domestic Shorthair',12,18),
  ('cat:domestic-longhair','cat','Domestic Longhair',12,18),
  ('cat:maine-coon','cat','Maine Coon',12,15),
  ('cat:siamese','cat','Siamese',12,18),
  ('cat:british-shorthair','cat','British Shorthair',12,16),
  ('cat:ragdoll','cat','Ragdoll',12,16),
  ('cat:russian-blue','cat','Russian Blue',12,18),
  ('cat:birman','cat','Birman',12,16),
  ('cat:siberian','cat','Siberian',12,16),
  ('cat:norwegian-forest','cat','Norwegian Forest Cat',12,16),
  ('cat:abyssinian','cat','Abyssinian',12,15),
  ('cat:burmese','cat','Burmese',12,16),
  ('cat:tonkinese','cat','Tonkinese',12,16),
  ('cat:turkish-angora','cat','Turkish Angora',12,16),
  ('rabbit:mini-rex','rabbit','Mini Rex',8,12),
  ('rabbit:rex','rabbit','Rex',7,10),
  ('rabbit:dutch','rabbit','Dutch Rabbit',8,12),
  ('rabbit:english-spot','rabbit','English Spot',8,12),
  ('rabbit:havana','rabbit','Havana',8,12),
  ('rabbit:flemish-giant','rabbit','Flemish Giant',5,8),
  ('rabbit:mixed','rabbit','Mixed-breed Rabbit',8,12),
  ('guinea-pig:american','guinea-pig','American Guinea Pig',5,7),
  ('guinea-pig:abyssinian','guinea-pig','Abyssinian Guinea Pig',5,7),
  ('guinea-pig:peruvian','guinea-pig','Peruvian Guinea Pig',5,7),
  ('guinea-pig:teddy','guinea-pig','Teddy Guinea Pig',5,7),
  ('guinea-pig:silkie','guinea-pig','Silkie Guinea Pig',5,7),
  ('hamster:syrian','hamster','Syrian Hamster',2,3),
  ('hamster:roborovski','hamster','Roborovski Hamster',2,3),
  ('hamster:winter-white','hamster','Winter White Dwarf Hamster',1.5,3),
  ('hamster:chinese','hamster','Chinese Hamster',2,3);

create table public.player_pets (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  breed_id text not null references public.pet_breeds(id),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40 and name !~ '[[:cntrl:]]'),
  adoption_request_id uuid not null,
  adopted_at timestamptz not null default now(),
  -- Ageing/sex/genetics are deliberately not yet invented.
  unique(profile_id, adoption_request_id)
);
create index player_pets_profile_idx on public.player_pets(profile_id);

-- Explicit capacity allocation by trusted backend only. No default capacity;
-- no adoption until housing suitability and species companionship rules are wired.
create table animal_kingdom.adoption_capacity (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  capacity integer not null check (capacity between 0 and 1)
);
alter table animal_kingdom.adoption_capacity enable row level security;
revoke all on animal_kingdom.adoption_capacity from public, anon, authenticated;

alter table public.pet_breeds enable row level security;
alter table public.player_pets enable row level security;
revoke all on public.pet_breeds, public.player_pets from public, anon, authenticated;
grant select on public.pet_breeds, public.player_pets to authenticated;
create policy pet_breeds_read on public.pet_breeds for select to authenticated using (true);
create policy player_pets_active_owner_read on public.player_pets for select to authenticated
using (profile_id = (select public.current_active_player_profile_id())
  and exists (select 1 from public.profiles p where p.id=player_pets.profile_id and p.user_id=(select auth.uid()) and p.deleted_at is null and p.died_at is null));

-- Trusted internal transaction; client cannot supply price, age, owner or stats.
create function animal_kingdom.adopt(p_profile_id uuid,p_breed_id text,p_name text,p_request_id uuid)
returns public.player_pets language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_pet public.player_pets;
  v_capacity integer;
  v_name text := btrim(p_name);
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  -- Serialize all pet writes for this character and recheck ownership under lock.
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if p_request_id is null or v_name is null or char_length(v_name) not between 1 and 40 or v_name ~ '[[:cntrl:]]' then
    raise exception 'invalid_adoption_request' using errcode='22023';
  end if;
  select * into v_pet from public.player_pets where profile_id=p_profile_id and adoption_request_id=p_request_id;
  if found then
    if v_pet.breed_id is distinct from p_breed_id or v_pet.name is distinct from v_name then
      raise exception 'adoption_request_conflict' using errcode='22023';
    end if;
    return v_pet;
  end if;
  -- One provisional slot, only a solitary hamster when explicitly enabled.
  -- Other species require the subsequent housing, care and companionship model.
  perform 1 from public.pet_breeds where id=p_breed_id and id='hamster:syrian' and adoption_enabled for share;
  if not found then raise exception 'adoption_unavailable'; end if;
  select capacity into v_capacity from animal_kingdom.adoption_capacity where profile_id=p_profile_id for share;
  if coalesce(v_capacity,0) <= (select count(*) from public.player_pets where profile_id=p_profile_id) then
    raise exception 'pet_capacity_reached';
  end if;
  insert into public.player_pets(profile_id,breed_id,name,adoption_request_id)
  values(p_profile_id,p_breed_id,v_name,p_request_id) returning * into v_pet;
  return v_pet;
end;
$$;
revoke all on function animal_kingdom.adopt(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function animal_kingdom.adopt(uuid,text,text,uuid) to authenticated;

create function public.adopt_pet(p_profile_id uuid,p_breed_id text,p_name text,p_request_id uuid)
returns public.player_pets language sql security invoker set search_path=pg_catalog as $$
  select animal_kingdom.adopt(p_profile_id,p_breed_id,p_name,p_request_id);
$$;
revoke all on function public.adopt_pet(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.adopt_pet(uuid,text,text,uuid) to authenticated;

-- No enabled breeds, capacity rows, or production mutations as shipped.
