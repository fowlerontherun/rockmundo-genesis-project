create function public.collect_npc_industry_activity_snapshot()
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare captured timestamptz:=date_trunc('hour',statement_timestamp()); result_at timestamptz;
begin
 if exists(select 1 from public.npc_industry_activity_snapshots where captured_at=captured) then return captured; end if;
 with events as (
 select user_id,created_at from public.game_activity_logs where activity_type='songwriting_session_started' and created_at>=captured-interval '30 days' and created_at<captured
 union all
 select user_id,created_at from public.activity_feed where activity_type in ('random_event_choice','gear_equip','gig_booking','busking_session') and created_at>=captured-interval '30 days' and created_at<captured
 ), eligible as (
 select e.* from events e join auth.users u on u.id=e.user_id
 where not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=e.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=e.user_id and r.role::text<>'user')
 and exists(select 1 from public.profiles p where p.user_id=e.user_id)
 )
 insert into public.npc_industry_activity_snapshots(captured_at,active_24h,active_7d,active_30d,source)
 select captured,count(distinct user_id) filter(where created_at>=captured-interval '24 hours'),count(distinct user_id) filter(where created_at>=captured-interval '7 days'),count(distinct user_id),'provisional_explicit_actions_v1'
 from eligible on conflict(captured_at) do nothing returning captured_at into result_at;
 return coalesce(result_at,captured);
end;
$$;
revoke all on function public.collect_npc_industry_activity_snapshot() from public,anon,authenticated;
grant execute on function public.collect_npc_industry_activity_snapshot() to service_role;
comment on function public.collect_npc_industry_activity_snapshot() is 'Hourly aggregate, provisional only. Client-writable sources and incomplete action coverage are not verified human activity. No live scheduling authority.';
