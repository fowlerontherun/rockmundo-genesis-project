-- Aggregate confirmed performances, never merely selected lineups.
-- Preserve canonical event timestamps; do not turn historical gigs into today's activity.
create function public.ingest_npc_industry_gig_activity()
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 insert into public.npc_industry_player_activity(user_id,action_kind,event_id,recorded_at)
 select distinct p.user_id,'gig_completed',g.id,g.completed_at
 from public.gig_outcomes g
 join public.gig_performers gp on gp.gig_id=g.gig_id and gp.band_id=g.band_id
 join public.profiles p on p.id=gp.profile_id
 join auth.users u on u.id=p.user_id
 where gp.lineup_status='performed' and gp.performed_at is not null
 and gp.performed_at<=statement_timestamp()
 and g.completed_at>=statement_timestamp()-interval '30 days' and g.completed_at<=statement_timestamp()
 and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text<>'user')
 on conflict(user_id,action_kind,event_id) do nothing;
 get diagnostics n=row_count;
 return n;
end;
$$;
revoke all on function public.ingest_npc_industry_gig_activity() from public,anon,authenticated,service_role;
comment on function public.ingest_npc_industry_gig_activity() is 'Trusted postgres batch only; imports confirmed performers from completed outcomes, preserving historical timestamps. No rewards or bookings. Does not establish full telemetry coverage.';
