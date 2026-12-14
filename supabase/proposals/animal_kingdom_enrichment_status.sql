-- Read-only owner status; no new training action or reward path.
-- Do not predict eligibility from the browser or take housing write locks here.
create function animal_kingdom.enrichment_status(p_profile_id uuid)
returns table(pet_id uuid,enabled boolean,confidence integer,sessions integer,last_session_at timestamptz,next_progress_at timestamptz)
language plpgsql stable security definer set search_path=pg_catalog as $status$
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id()
    or not exists(select 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
      and p.is_active is true and p.deleted_at is null and p.died_at is null) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  return query
  select pp.id,coalesce(c.enabled,false),coalesce(t.confidence,0),coalesce(t.sessions,0),t.last_session_at,
    case when c.enabled and t.confidence<100 and t.last_session_at+interval '4 hours'>statement_timestamp()
      then t.last_session_at+interval '4 hours' else null end
  from public.player_pets pp
  left join animal_kingdom.enrichment_training_control c on c.singleton
  left join animal_kingdom.pet_enrichment_progress t on t.pet_id=pp.id
  where pp.profile_id=p_profile_id and pp.breed_id='hamster:syrian' and pp.memorialized_at is null
  order by pp.id;
end $status$;
revoke all on function animal_kingdom.enrichment_status(uuid) from public,anon,authenticated,service_role;
grant execute on function animal_kingdom.enrichment_status(uuid) to authenticated;
create function public.get_pet_enrichment_status(p_profile_id uuid)
returns table(pet_id uuid,enabled boolean,confidence integer,sessions integer,last_session_at timestamptz,next_progress_at timestamptz)
language sql stable security invoker set search_path=pg_catalog as $status$
  select * from animal_kingdom.enrichment_status(p_profile_id);
$status$;
revoke all on function public.get_pet_enrichment_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_pet_enrichment_status(uuid) to authenticated;
