-- Undeployed read-only candidate; requires care skill XP and canonical catalogue.
-- Expose only the active owner's three pilot skill rows, never a reward endpoint.
create function animal_kingdom.care_skill_status(p_profile_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $status$
begin
  if auth.uid() is null or p_profile_id is null
    or p_profile_id is distinct from public.current_active_player_profile_id()
    or not exists(select 1 from public.profiles p where p.id=p_profile_id
      and p.user_id=auth.uid() and p.is_active and p.deleted_at is null and p.died_at is null) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'rewards_enabled',exists(select 1 from animal_kingdom.care_skill_control where singleton and enabled),
    'skills',coalesce((select jsonb_agg(jsonb_build_object(
      'slug',d.slug,'max_level',d.max_level,
      'status',case when not d.is_active or d.is_hidden then 'disabled'
        when not animal_kingdom.animal_skill_prerequisites_met(p_profile_id,d.slug::text)
          or not public.skill_tier_unlocked(p_profile_id,d.slug::text) then 'locked'
        when coalesce(s.current_level,0)>=d.max_level then 'mastered'
        when coalesce(s.current_level,0)>=1 then 'learning'
        else 'available' end,
      'progress',case when s.id is not null then jsonb_build_object(
        'level',s.current_level,'xp',s.current_xp,'required_xp',s.required_xp) else null end
    ) order by d.display_order)
    from public.skill_definitions d
    left join public.skill_progress s on s.profile_id=p_profile_id and s.skill_slug=d.slug
    where d.category='Animal Kingdom' and d.slug in ('animal_basic_care','animal_nutrition','animal_behaviour')),'[]'::jsonb)
  );
end $status$;
revoke all on function animal_kingdom.care_skill_status(uuid) from public,anon,authenticated,service_role;
grant execute on function animal_kingdom.care_skill_status(uuid) to authenticated;
create function public.get_pet_care_skill_status(p_profile_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog as $status$
  select animal_kingdom.care_skill_status(p_profile_id);
$status$;
revoke all on function public.get_pet_care_skill_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_pet_care_skill_status(uuid) to authenticated;
