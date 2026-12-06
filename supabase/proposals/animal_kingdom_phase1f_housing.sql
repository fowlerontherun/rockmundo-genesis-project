-- Phase 1F candidate, apply AFTER phase 1B in disposable DB only.
-- An approval represents a reviewed enclosure/permission, not automatic eligibility
-- from an accommodation tier. Only trusted backend may assign it.
create table animal_kingdom.housing_approvals (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  property_id uuid references public.player_properties(id) on delete cascade,
  rental_id uuid references public.player_rentals(id) on delete cascade,
  check (num_nonnulls(property_id,rental_id)=1)
);
alter table animal_kingdom.housing_approvals enable row level security;
revoke all on animal_kingdom.housing_approvals from public,anon,authenticated;

-- Private, invoker helper: called by the already authorized adoption transaction.
-- Lock approval and underlying accommodation rows while checking them.
create function animal_kingdom.has_approved_housing(p_profile_id uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare
  v_approval animal_kingdom.housing_approvals;
  v_country text;
begin
  select c.country into v_country from public.profiles p
    join public.cities c on c.id=p.current_city_id
    where p.id=p_profile_id;
  if v_country is null then return false; end if;
  select * into v_approval from animal_kingdom.housing_approvals
    where profile_id=p_profile_id for share;
  if not found then return false; end if;
  if v_approval.property_id is not null then
    perform 1 from public.player_properties pp
      join public.housing_types ht on ht.id=pp.housing_type_id
      where pp.id=v_approval.property_id and pp.profile_id=p_profile_id
        and pp.country=v_country and ht.country=v_country
        and pp.is_primary is true and pp.is_rented_out is false and ht.is_active is true
      for share of pp,ht;
    return found;
  end if;
  perform 1 from public.player_rentals pr
    join public.rental_types rt on rt.id=pr.rental_type_id
    where pr.id=v_approval.rental_id and pr.profile_id=p_profile_id
      and pr.country=v_country and pr.status='active' and pr.ended_at is null
    for share of pr,rt;
  return found;
end $$;
revoke all on function animal_kingdom.has_approved_housing(uuid) from public,anon,authenticated;

create or replace function animal_kingdom.adopt(p_profile_id uuid,p_breed_id text,p_name text,p_request_id uuid)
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
  if not animal_kingdom.has_approved_housing(p_profile_id) then
    raise exception 'pet_housing_not_approved';
  end if;
  insert into public.player_pets(profile_id,breed_id,name,adoption_request_id)
  values(p_profile_id,p_breed_id,v_name,p_request_id) returning * into v_pet;
  return v_pet;
end;
$$;

-- Preserve phase 1B grants; no approval rows or adoption enabled by this candidate.
