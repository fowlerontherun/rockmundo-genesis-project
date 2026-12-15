create table public.npc_industry_gig_reschedules (
 plan_id uuid primary key references public.npc_industry_gig_proposals(plan_id),
 old_starts_at timestamptz not null,
 new_starts_at timestamptz not null,
 rescheduled_at timestamptz not null default statement_timestamp(),
 check(new_starts_at>old_starts_at)
);
alter table public.npc_industry_gig_reschedules enable row level security;
revoke all on public.npc_industry_gig_reschedules from public,anon,authenticated,service_role;
grant select on public.npc_industry_gig_reschedules to service_role;
create function public.reschedule_npc_industry_gig(p_plan uuid,p_new_start timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare q public.npc_industry_gig_proposals%rowtype; p public.npc_industry_plans%rowtype; prior timestamptz; v public.venues%rowtype;
begin
 if p_plan is null or p_new_start is null then return false; end if;
 lock table public.npc_industry_plans in share row exclusive mode;
 perform 1 from public.npc_industry_config where singleton and enabled and not dry_run for update;
 if not found then return false; end if;
 select new_starts_at into prior from public.npc_industry_gig_reschedules where plan_id=p_plan;
 if found then return prior=p_new_start; end if;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' or p.status<>'committed' then return false; end if;
 select * into q from public.npc_industry_gig_proposals where plan_id=p_plan for update;
 if not found or q.starts_at<>p.scheduled_at or q.starts_at<=statement_timestamp()
 or p_new_start<statement_timestamp()+interval '48 hours' or p_new_start<=q.starts_at
 or p_new_start>q.starts_at+interval '14 days'
 or date_trunc('week',p_new_start at time zone 'UTC')<>date_trunc('week',q.starts_at at time zone 'UTC') then return false; end if;
 if exists(select 1 from public.npc_industry_tour_dates where gig_plan_id=p_plan)
 or exists(select 1 from public.npc_industry_gig_tickets where plan_id=p_plan)
 or exists(select 1 from public.npc_industry_support_invitations where plan_id=p_plan)
 or exists(select 1 from public.npc_industry_farewell_tours where artist_id=p.artist_id) then return false; end if;
 lock table public.gigs in share mode nowait;
 select * into v from public.venues where id=q.venue_id for update nowait;
 if not found or v.capacity is distinct from q.capacity then return false; end if;
 if not exists(select 1 from public.gigs g where g.venue_id=q.venue_id and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date and g.status is distinct from 'cancelled') then return false; end if;
 if exists(select 1 from public.find_npc_industry_alternative_venues(p_plan)) then return false; end if;
 if exists(select 1 from public.npc_industry_gig_proposals other where other.plan_id<>p_plan and other.venue_id=q.venue_id and other.starts_at=p_new_start) then return false; end if;
 if exists(select 1 from public.npc_industry_plans other where other.id<>p_plan and other.artist_id=p.artist_id and other.status in ('proposed','committed') and abs(extract(epoch from other.scheduled_at-p_new_start))<86400) then return false; end if;
 update public.npc_industry_plans set scheduled_at=p_new_start where id=p_plan;
 update public.npc_industry_gig_proposals set starts_at=p_new_start where plan_id=p_plan;
 if not public.confirm_npc_industry_gig(p_plan) then raise exception 'Replacement date invalid' using errcode='P0002'; end if;
 insert into public.npc_industry_gig_reschedules(plan_id,old_starts_at,new_starts_at) values(p_plan,q.starts_at,p_new_start);
 update public.npc_industry_venue_conflicts set resolved_at=statement_timestamp() where plan_id=p_plan;
 return true;
exception when lock_not_available or unique_violation or sqlstate 'P0002' then return false;
end;
$$;
revoke all on function public.reschedule_npc_industry_gig(uuid,timestamptz) from public,anon,authenticated,service_role;
comment on function public.reschedule_npc_industry_gig(uuid,timestamptz) is 'Operator-only single same-week date change for future standalone committed gigs without tickets or support invitations. Preserves weekly budgets; reuses confirmation validation. No automatic scheduler.';
