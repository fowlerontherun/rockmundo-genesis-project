-- Phase 1Q pilot candidate: free basic care, no health loss or economic rewards.
-- Elapsed-time display scores never fall below a basic-care floor, including
-- during outages and offline periods. No ageing or medical simulation yet.
alter table public.player_pets
  add column last_fed_at timestamptz,
  add column last_played_at timestamptz,
  add column bond integer not null default 0 check(bond between 0 and 100);

-- Invoker uses existing owner RLS. Scores are calculated with server time.
create function public.get_pet_welfare(p_profile_id uuid)
returns table(pet_id uuid,nutrition integer,happiness integer,bond integer,feed_ready boolean,play_ready boolean)
language sql stable security invoker set search_path=pg_catalog as $$
  select pp.id,
    greatest(60,100-least(40,greatest(0,floor(extract(epoch from (now()-coalesce(pp.last_fed_at,pp.adopted_at)))/3600)*2))::integer),
    greatest(50,100-least(50,greatest(0,floor(extract(epoch from (now()-coalesce(pp.last_played_at,pp.adopted_at)))/3600)*2))::integer),
    pp.bond,
    pp.last_fed_at is null or pp.last_fed_at<=now()-interval '8 hours',
    pp.last_played_at is null or pp.last_played_at<=now()-interval '4 hours'
  from public.player_pets pp
  where pp.profile_id=p_profile_id and pp.profile_id=public.current_active_player_profile_id()
    and pp.breed_id='hamster:syrian';
$$;
revoke all on function public.get_pet_welfare(uuid) from public,anon,authenticated;
grant execute on function public.get_pet_welfare(uuid) to authenticated;

create function animal_kingdom.perform_basic_care(p_profile_id uuid,p_pet_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if p_action is null or p_action not in ('feed','play') or p_pet_id is null then
    raise exception 'invalid_care_action' using errcode='22023';
  end if;
  perform 1 from public.player_pets pp where pp.id=p_pet_id and pp.profile_id=p_profile_id and pp.breed_id='hamster:syrian' for update;
  if not found then raise exception 'pet_not_found' using errcode='42501'; end if;
  if not animal_kingdom.has_approved_housing(p_profile_id)
    or exists(select 1 from animal_kingdom.emergency_boarding eb where eb.pet_id=p_pet_id and eb.returned_at is null) then
    raise exception 'pet_care_requires_home';
  end if;
  v_now:=clock_timestamp();
  if p_action='feed' then
    update public.player_pets set last_fed_at=v_now where id=p_pet_id
      and (last_fed_at is null or last_fed_at<=v_now-interval '8 hours');
  else
    update public.player_pets set last_played_at=v_now,bond=least(100,bond+2) where id=p_pet_id
      and (last_played_at is null or last_played_at<=v_now-interval '4 hours');
  end if;
  return found;
end $$;
revoke all on function animal_kingdom.perform_basic_care(uuid,uuid,text) from public,anon,authenticated;
grant execute on function animal_kingdom.perform_basic_care(uuid,uuid,text) to authenticated;

create function public.perform_pet_basic_care(p_profile_id uuid,p_pet_id uuid,p_action text)
returns boolean language sql security invoker set search_path=pg_catalog as $$
  select animal_kingdom.perform_basic_care(p_profile_id,p_pet_id,p_action);
$$;
revoke all on function public.perform_pet_basic_care(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.perform_pet_basic_care(uuid,uuid,text) to authenticated;
