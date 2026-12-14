-- Phase 1K candidate only; apply after ownership and housing proposals.
-- Preserve original request content separately from editable display name.
alter table public.player_pets add column adoption_name text;
update public.player_pets set adoption_name=name;
alter table public.player_pets alter column adoption_name set not null;
alter table public.player_pets add constraint player_pets_adoption_name_valid
  check (adoption_name=btrim(adoption_name) and char_length(adoption_name) between 1 and 40 and adoption_name !~ '[[:cntrl:]]');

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
    if v_pet.breed_id is distinct from p_breed_id or v_pet.adoption_name is distinct from v_name then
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
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id)
  values(p_profile_id,p_breed_id,v_name,v_name,p_request_id) returning * into v_pet;
  return v_pet;
end;
$$;


-- Private definer with the same profile lock order as adoption.
create function animal_kingdom.rename_pet(p_profile_id uuid,p_pet_id uuid,p_name text)
returns public.player_pets language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_pet public.player_pets;
  v_name text := btrim(p_name);
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if p_pet_id is null or v_name is null or char_length(v_name) not between 1 and 40 or v_name ~ '[[:cntrl:]]' then
    raise exception 'invalid_pet_name' using errcode='22023';
  end if;
  update public.player_pets set name=v_name where id=p_pet_id and profile_id=p_profile_id returning * into v_pet;
  if not found then raise exception 'pet_not_found' using errcode='42501'; end if;
  return v_pet;
end $$;
revoke all on function animal_kingdom.rename_pet(uuid,uuid,text) from public,anon,authenticated;
grant execute on function animal_kingdom.rename_pet(uuid,uuid,text) to authenticated;

create function public.rename_pet(p_profile_id uuid,p_pet_id uuid,p_name text)
returns public.player_pets language sql security invoker set search_path=pg_catalog as $$
  select animal_kingdom.rename_pet(p_profile_id,p_pet_id,p_name);
$$;
revoke all on function public.rename_pet(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.rename_pet(uuid,uuid,text) to authenticated;
