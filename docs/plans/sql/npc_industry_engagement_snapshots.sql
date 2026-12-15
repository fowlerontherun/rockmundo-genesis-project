-- Separate diagnostic counts; deliberately not the verified planner input.
create table public.npc_industry_engagement_snapshots (
 captured_at timestamptz primary key,
 category text not null default 'protected_partial_v1' check(category='protected_partial_v1'),
 direct_24h integer not null check(direct_24h>=0),
 direct_7d integer not null check(direct_7d>=direct_24h),
 direct_30d integer not null check(direct_30d>=direct_7d),
 scheduled_24h integer not null check(scheduled_24h>=0),
 scheduled_7d integer not null check(scheduled_7d>=scheduled_24h),
 scheduled_30d integer not null check(scheduled_30d>=scheduled_7d),
 combined_24h integer not null check(combined_24h>=greatest(direct_24h,scheduled_24h) and combined_24h<=direct_24h+scheduled_24h),
 combined_7d integer not null check(combined_7d>=greatest(combined_24h,direct_7d,scheduled_7d) and combined_7d<=direct_7d+scheduled_7d),
 combined_30d integer not null check(combined_30d>=greatest(combined_7d,direct_30d,scheduled_30d) and combined_30d<=direct_30d+scheduled_30d)
);
alter table public.npc_industry_engagement_snapshots enable row level security;
revoke all on public.npc_industry_engagement_snapshots from public,anon,authenticated,service_role;
grant select on public.npc_industry_engagement_snapshots to service_role;
create function public.collect_npc_industry_engagement_snapshot()
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare captured timestamptz:=date_trunc('hour',statement_timestamp());
begin
 if exists(select 1 from public.npc_industry_engagement_snapshots where captured_at=captured) then return captured; end if;
 with eligible as (
 select a.user_id,a.recorded_at,a.action_kind from public.npc_industry_player_activity a join auth.users u on u.id=a.user_id
 where a.recorded_at>=captured-interval '30 days' and a.recorded_at<captured
 and a.action_kind in ('education_completed','gig_completed','recording_completed')
 and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=a.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=a.user_id and r.role::text<>'user')
 )
 insert into public.npc_industry_engagement_snapshots(captured_at,direct_24h,direct_7d,direct_30d,scheduled_24h,scheduled_7d,scheduled_30d,combined_24h,combined_7d,combined_30d)
 select captured,
 count(distinct user_id) filter(where action_kind='education_completed' and recorded_at>=captured-interval '24 hours'),
 count(distinct user_id) filter(where action_kind='education_completed' and recorded_at>=captured-interval '7 days'),
 count(distinct user_id) filter(where action_kind='education_completed'),
 count(distinct user_id) filter(where action_kind in ('gig_completed','recording_completed') and recorded_at>=captured-interval '24 hours'),
 count(distinct user_id) filter(where action_kind in ('gig_completed','recording_completed') and recorded_at>=captured-interval '7 days'),
 count(distinct user_id) filter(where action_kind in ('gig_completed','recording_completed')),
 count(distinct user_id) filter(where recorded_at>=captured-interval '24 hours'),
 count(distinct user_id) filter(where recorded_at>=captured-interval '7 days'),
 count(distinct user_id)
 from eligible on conflict(captured_at) do nothing;
 return captured;
end;
$$;
revoke all on function public.collect_npc_industry_engagement_snapshot() from public,anon,authenticated,service_role;
comment on table public.npc_industry_engagement_snapshots is 'Partial coverage diagnostics, not DAU or verified planning input. Direct=education claims; scheduled=gig and recording completions. Combined distinct accounts, not summed counts.';
do $$
begin
 if current_user<>'postgres' then raise exception 'Trusted scheduler owner required'; end if;
 if not exists(select 1 from cron.job where jobname='npc-industry-engagement-snapshot') then
 perform cron.schedule('npc-industry-engagement-snapshot','27 * * * *','select public.refresh_npc_industry_activity_ledger(); select public.collect_npc_industry_engagement_snapshot();');
 end if;
end;
$$;
