create table public.npc_industry_venue_conflicts (
 plan_id uuid primary key references public.npc_industry_gig_proposals(plan_id),
 reason text not null check(reason in ('player_booking','capacity_changed','venue_missing')),
 first_detected_at timestamptz not null default statement_timestamp(),
 last_detected_at timestamptz not null default statement_timestamp(),
 resolved_at timestamptz,
 check(last_detected_at>=first_detected_at)
);
alter table public.npc_industry_venue_conflicts enable row level security;
revoke all on public.npc_industry_venue_conflicts from public,anon,authenticated,service_role;
grant select on public.npc_industry_venue_conflicts to service_role;
create function public.detect_npc_industry_venue_conflicts()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare detected integer; cleared integer; t timestamptz:=statement_timestamp();
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 with conflicts as (
 select p.id,case when v.id is null then 'venue_missing'
 when v.capacity is distinct from q.capacity then 'capacity_changed'
 else 'player_booking' end reason
 from public.npc_industry_plans p
 join public.npc_industry_gig_proposals q on q.plan_id=p.id
 left join public.venues v on v.id=q.venue_id
 where p.kind='gig' and p.status in ('proposed','committed')
 and (v.id is null or v.capacity is distinct from q.capacity or exists(
 select 1 from public.gigs g where g.venue_id=q.venue_id
 and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date
 and g.status is distinct from 'cancelled'))
 )
 insert into public.npc_industry_venue_conflicts(plan_id,reason,first_detected_at,last_detected_at)
 select id,reason,t,t from conflicts
 on conflict(plan_id) do update set reason=excluded.reason,last_detected_at=t,resolved_at=null;
 get diagnostics detected=row_count;
 update public.npc_industry_venue_conflicts x set resolved_at=t
 where x.resolved_at is null and not exists(
 select 1 from public.npc_industry_plans p join public.npc_industry_gig_proposals q on q.plan_id=p.id
 left join public.venues v on v.id=q.venue_id
 where p.id=x.plan_id and p.status in ('proposed','committed')
 and (v.id is null or v.capacity is distinct from q.capacity or exists(
 select 1 from public.gigs g where g.venue_id=q.venue_id
 and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date
 and g.status is distinct from 'cancelled')));
 get diagnostics cleared=row_count;
 return jsonb_build_object('detected',detected,'cleared',cleared);
end;
$$;
revoke all on function public.detect_npc_industry_venue_conflicts() from public,anon,authenticated,service_role;
comment on function public.detect_npc_industry_venue_conflicts() is 'Diagnostic only; matches current UTC-day player booking conflict policy, tracks unresolved NPC conflicts without altering bookings, tickets or tour dates. Runs even when simulation paused.';
do $$
begin
 if current_user <> 'postgres' then raise exception 'Trusted scheduler owner required'; end if;
 if not exists(select 1 from cron.job where jobname='npc-industry-venue-conflicts') then
 perform cron.schedule('npc-industry-venue-conflicts','42 * * * *','select public.detect_npc_industry_venue_conflicts();');
 end if;
end;
$$;
