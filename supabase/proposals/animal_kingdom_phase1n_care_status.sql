-- Phase 1N candidate only. Apply after Phase 1K in disposable tests.
-- A virtual temporary-care requirement, derived from actual accommodation.
-- This does NOT run a shelter, charge money, award benefits or advance age.
-- Future care/benefit processors must check this server-derived state.
create function animal_kingdom.pet_care_status(p_profile_id uuid)
returns table(pet_id uuid,care_status text)
language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_housed boolean;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for share;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  v_housed := animal_kingdom.has_approved_housing(p_profile_id);
  return query select pp.id,
    case when v_housed then 'approved_home'::text else 'temporary_care_required'::text end
    from public.player_pets pp where pp.profile_id=p_profile_id order by pp.id;
end $$;
revoke all on function animal_kingdom.pet_care_status(uuid) from public,anon,authenticated;
grant execute on function animal_kingdom.pet_care_status(uuid) to authenticated;

create function public.get_pet_care_status(p_profile_id uuid)
returns table(pet_id uuid,care_status text)
language sql security invoker set search_path=pg_catalog as $$
  select * from animal_kingdom.pet_care_status(p_profile_id);
$$;
revoke all on function public.get_pet_care_status(uuid) from public,anon,authenticated;
grant execute on function public.get_pet_care_status(uuid) to authenticated;
