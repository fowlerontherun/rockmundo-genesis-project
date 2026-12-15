-- Simulated ticket refunds only. Never touches player wallets or canonical gigs.
create table public.npc_industry_gig_cancellations (
 plan_id uuid primary key references public.npc_industry_gig_proposals(plan_id),
 reason text not null check(reason in ('player_booking','capacity_changed','venue_missing')),
 tickets_refunded integer not null check(tickets_refunded>=0),
 refund_value numeric(18,2) not null check(refund_value>=0),
 cancelled_at timestamptz not null default statement_timestamp(),
 check(tickets_refunded>0 or refund_value=0)
);
alter table public.npc_industry_gig_cancellations enable row level security;
revoke all on public.npc_industry_gig_cancellations from public,anon,authenticated,service_role;
grant select on public.npc_industry_gig_cancellations to service_role;
create function public.cancel_conflicted_npc_industry_gig(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; q public.npc_industry_gig_proposals%rowtype; v public.venues%rowtype; t public.npc_industry_gig_tickets%rowtype; why text; refund_count integer:=0; refund_amount numeric:=0;
begin
 if p_plan is null then return false; end if;
 lock table public.npc_industry_plans in share row exclusive mode;
 if exists(select 1 from public.npc_industry_gig_cancellations where plan_id=p_plan) then return true; end if;
 perform 1 from public.npc_industry_config where singleton and enabled and not dry_run for update;
 if not found then return false; end if;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' or p.status not in ('proposed','committed') then return false; end if;
 select * into q from public.npc_industry_gig_proposals where plan_id=p_plan for update;
 if not found or q.starts_at<>p.scheduled_at then return false; end if;
 if exists(select 1 from public.npc_industry_tour_dates where gig_plan_id=p_plan)
 or exists(select 1 from public.npc_industry_gig_results where plan_id=p_plan)
 or exists(select 1 from public.npc_industry_support_invitations where plan_id=p_plan and status='pending') then return false; end if;
 -- Cancellation is a last resort after the 48-hour relocation/reschedule window.
 if q.starts_at>=statement_timestamp()+interval '48 hours' then return false; end if;
 lock table public.gigs in share mode nowait;
 select * into v from public.venues where id=q.venue_id for update nowait;
 if not found then why:='venue_missing';
 elsif v.capacity is distinct from q.capacity then why:='capacity_changed';
 elsif exists(select 1 from public.gigs g where g.venue_id=q.venue_id and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date and g.status is distinct from 'cancelled') then why:='player_booking';
 else return false; end if;
 select * into t from public.npc_industry_gig_tickets where plan_id=p_plan for update;
 if found then refund_count:=t.tickets_sold; refund_amount:=round(t.tickets_sold*t.price,2); end if;
 insert into public.npc_industry_gig_cancellations(plan_id,reason,tickets_refunded,refund_value)
 values(p_plan,why,refund_count,refund_amount);
 update public.npc_industry_plans set status='cancelled' where id=p_plan;
 update public.npc_industry_venue_conflicts set resolved_at=statement_timestamp() where plan_id=p_plan;
 return true;
exception when lock_not_available or unique_violation then return false;
end;
$$;
revoke all on function public.cancel_conflicted_npc_industry_gig(uuid) from public,anon,authenticated,service_role;
comment on function public.cancel_conflicted_npc_industry_gig(uuid) is 'Operator-only late conflict cancellation for standalone NPC gigs. Records full simulated ticket refunds once, preserving original ticket ledger. Excludes tour dates and pending support invitations. No player balances or bookings touched.';
