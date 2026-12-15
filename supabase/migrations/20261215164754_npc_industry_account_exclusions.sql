create table public.npc_industry_account_exclusions (
 user_id uuid primary key references auth.users(id) on delete cascade,
 reason text not null check(reason in ('test','automation','internal','other')),
 note text not null check(length(btrim(note)) between 1 and 500),
 excluded_at timestamptz not null default statement_timestamp()
);
alter table public.npc_industry_account_exclusions enable row level security;
revoke all on public.npc_industry_account_exclusions from public,anon,authenticated,service_role;
comment on table public.npc_industry_account_exclusions is 'Operator-managed telemetry exclusions only. Does not ban accounts or alter gameplay. Historical snapshots remain immutable.';
create or replace function public.collect_npc_industry_engagement_snapshot()
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare captured timestamptz:=date_trunc('hour',statement_timestamp());
begin
 if exists(select 1 from public.npc_industry_engagement_snapshots where captured_at=captured) then return captured; end if;
 with eligible as (
 select a.user_id,a.recorded_at,a.action_kind from public.npc_industry_player_activity a join auth.users u on u.id=a.user_id
 where a.recorded_at>=captured-interval '30 days' and a.recorded_at<captured
 and a.action_kind in ('education_completed','gig_completed','recording_completed')
 and not coalesce(u.is_anonymous,false)
 and not exists(select 1 from public.npc_industry_account_exclusions x where x.user_id=a.user_id)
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
