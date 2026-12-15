create function public.ingest_npc_industry_writing_practice_activity()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare w integer; s integer;
begin
 insert into public.npc_industry_player_activity(user_id,action_kind,event_id,recorded_at)
 select p.user_id,'songwriting_completed',a.id,a.completed_at
 from public.songwriting_sessions a join public.profiles p on p.id=a.profile_id and p.user_id=a.user_id
 join auth.users u on u.id=p.user_id
 where a.completed_at>=statement_timestamp()-interval '30 days' and a.completed_at<=statement_timestamp()
 and (a.auto_completed is true or a.status='completed')
 and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text<>'user')
 on conflict(user_id,action_kind,event_id) do nothing;
 get diagnostics w=row_count;
 insert into public.npc_industry_player_activity(user_id,action_kind,event_id,recorded_at)
 select p.user_id,'practice_completed',a.activity_id,min(a.awarded_at)
 from public.skill_practice_reward_ledger a join public.profiles p on p.id=a.profile_id
 join auth.users u on u.id=p.user_id
 where a.xp_awarded>0 and a.awarded_at>=statement_timestamp()-interval '30 days' and a.awarded_at<=statement_timestamp()
 and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text<>'user')
 group by p.user_id,a.activity_id
 on conflict(user_id,action_kind,event_id) do nothing;
 get diagnostics s=row_count;
 return jsonb_build_object('songwriting_events',w,'practice_events',s);
end;
$$;
revoke all on function public.ingest_npc_industry_writing_practice_activity() from public,anon,authenticated,service_role;
create or replace function public.refresh_npc_industry_activity_ledger()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g integer; r integer; e integer; wp jsonb;
begin
 g:=public.ingest_npc_industry_gig_activity();
 r:=public.ingest_npc_industry_recording_activity();
 e:=public.ingest_npc_industry_education_activity();
 wp:=public.ingest_npc_industry_writing_practice_activity();
 return jsonb_build_object('gig_events',g,'recording_events',r,'education_events',e)||wp;
end;
$$;
revoke all on function public.refresh_npc_industry_activity_ledger() from public,anon,authenticated,service_role;
alter table public.npc_industry_engagement_snapshots drop constraint npc_industry_engagement_snapshots_category_check;
alter table public.npc_industry_engagement_snapshots add constraint npc_industry_engagement_snapshots_category_check check(category in ('protected_partial_v1','protected_partial_v2'));
create or replace function public.collect_npc_industry_engagement_snapshot()
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare captured timestamptz:=date_trunc('hour',statement_timestamp());
begin
 if exists(select 1 from public.npc_industry_engagement_snapshots where captured_at=captured) then return captured; end if;
 with eligible as (
 select a.user_id,a.recorded_at,a.action_kind from public.npc_industry_player_activity a join auth.users u on u.id=a.user_id
 where a.recorded_at>=captured-interval '30 days' and a.recorded_at<captured
 and a.action_kind in ('education_completed','gig_completed','recording_completed','songwriting_completed','practice_completed')
 and not coalesce(u.is_anonymous,false)
 and not exists(select 1 from public.npc_industry_account_exclusions x where x.user_id=a.user_id)
 and exists(select 1 from public.user_roles r where r.user_id=a.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=a.user_id and r.role::text<>'user')
 )
 insert into public.npc_industry_engagement_snapshots(captured_at,category,direct_24h,direct_7d,direct_30d,scheduled_24h,scheduled_7d,scheduled_30d,combined_24h,combined_7d,combined_30d)
 select captured,'protected_partial_v2',
 count(distinct user_id) filter(where action_kind='education_completed' and recorded_at>=captured-interval '24 hours'),
 count(distinct user_id) filter(where action_kind='education_completed' and recorded_at>=captured-interval '7 days'),
 count(distinct user_id) filter(where action_kind='education_completed'),
 count(distinct user_id) filter(where action_kind<>'education_completed' and recorded_at>=captured-interval '24 hours'),
 count(distinct user_id) filter(where action_kind<>'education_completed' and recorded_at>=captured-interval '7 days'),
 count(distinct user_id) filter(where action_kind<>'education_completed'),
 count(distinct user_id) filter(where recorded_at>=captured-interval '24 hours'),
 count(distinct user_id) filter(where recorded_at>=captured-interval '7 days'),
 count(distinct user_id)
 from eligible on conflict(captured_at) do nothing;
 return captured;
end;
$$;
revoke all on function public.collect_npc_industry_engagement_snapshot() from public,anon,authenticated,service_role;
comment on table public.npc_industry_engagement_snapshots is 'Partial diagnostic counts only. V2 adds songwriting and skill practice to scheduled gameplay. Historical V1 snapshots remain unchanged.';
