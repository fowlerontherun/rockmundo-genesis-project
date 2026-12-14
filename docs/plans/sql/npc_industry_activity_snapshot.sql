with events as (
select user_id,created_at from public.game_activity_logs where activity_type='songwriting_session_started' and created_at>=now()-interval '30 days'
union all select user_id,created_at from public.activity_feed where activity_type in ('random_event_choice','gear_equip','gig_booking','busking_session') and created_at>=now()-interval '30 days'
), eligible as (
select e.* from events e join auth.users u on u.id=e.user_id where not coalesce(u.is_anonymous,false) and not exists(select 1 from public.user_roles r where r.user_id=e.user_id and r.role::text <> 'user') and exists(select 1 from public.profiles p where p.user_id=e.user_id) and e.created_at<=now()
)
insert into public.npc_industry_activity_snapshots(captured_at,active_24h,active_7d,active_30d,source)
select now(),count(distinct user_id) filter(where created_at>=now()-interval '24 hours'),count(distinct user_id) filter(where created_at>=now()-interval '7 days'),count(distinct user_id),'provisional_explicit_actions_v1' from eligible returning captured_at,active_24h,active_7d,active_30d,source;