create table public.npc_industry_partial_tour_results (
 plan_id uuid primary key references public.npc_industry_tours(plan_id),
 scheduled_performances integer not null check(scheduled_performances between 2 and 30),
 completed_performances integer not null check(completed_performances>=0),
 cancelled_performances integer not null check(cancelled_performances>0),
 tickets_sold bigint not null check(tickets_sold>=0),
 attendance bigint not null check(attendance between 0 and tickets_sold),
 tickets_refunded bigint not null check(tickets_refunded>=0),
 refund_value numeric not null check(refund_value>=0),
 gross numeric not null check(gross>=0),
 gig_costs numeric not null check(gig_costs>=0),
 travel_costs numeric not null check(travel_costs>=0),
 operating_profit numeric generated always as (gross-gig_costs-travel_costs) stored,
 fans_awarded bigint not null check(fans_awarded>=0),
 fame_awarded integer not null check(fame_awarded>=0),
 skill_awarded integer not null check(skill_awarded>=0),
 settled_at timestamptz not null default statement_timestamp(),
 check(completed_performances+cancelled_performances=scheduled_performances)
);
alter table public.npc_industry_partial_tour_results enable row level security;
revoke all on public.npc_industry_partial_tour_results from public,anon,authenticated,service_role;
grant select on public.npc_industry_partial_tour_results to service_role;
create function public.settle_partial_npc_industry_tour(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; t public.npc_industry_tours%rowtype; d record; travel numeric;
begin
 if p_plan is null then return false; end if;
 lock table public.npc_industry_plans in share row exclusive mode;
 if exists(select 1 from public.npc_industry_partial_tour_results where plan_id=p_plan) then return true; end if;
 perform 1 from public.npc_industry_config where singleton and enabled and not dry_run for update;
 if not found then return false; end if;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'tour' or p.status<>'committed' then return false; end if;
 select * into t from public.npc_industry_tours where plan_id=p.id;
 if not found or t.ends_at>statement_timestamp() then return false; end if;
 if exists(select 1 from public.npc_industry_tour_results where plan_id=p.id) or exists(select 1 from public.npc_industry_skill_awards where plan_id=p.id) then return false; end if;
 if exists(select 1 from generate_series(1,t.date_count) pos(i) left join public.npc_industry_tour_dates td on td.tour_plan_id=p.id and td.position=pos.i where td.gig_plan_id is null) then return false; end if;
 if exists(
 select 1 from public.npc_industry_tour_dates td join public.npc_industry_plans gp on gp.id=td.gig_plan_id
 left join public.npc_industry_gig_results gr on gr.plan_id=gp.id
 left join public.npc_industry_gig_finance gf on gf.plan_id=gp.id
 left join public.npc_industry_gig_growth_awards ga on ga.plan_id=gp.id
 left join public.npc_industry_gig_cancellations gc on gc.plan_id=gp.id
 left join public.npc_industry_gig_tickets gt on gt.plan_id=gp.id
 where td.tour_plan_id=p.id and (gp.artist_id<>p.artist_id or gp.kind<>'gig' or not (
 (gp.status='completed' and gr.plan_id is not null and gf.plan_id is not null and ga.plan_id is not null and gc.plan_id is null)
 or (gp.status='cancelled' and gc.plan_id is not null and gr.plan_id is null and gf.plan_id is null and ga.plan_id is null and gc.tickets_refunded=coalesce(gt.tickets_sold,0) and gc.refund_value=coalesce(gt.gross_ticket_value,0))
 ))) then return false; end if;
 select count(*) n,count(*) filter(where gp.status='completed') done,count(*) filter(where gp.status='cancelled') cancelled,
 coalesce(sum(gr.tickets_sold),0) tickets,coalesce(sum(gr.attendance),0) attendance,coalesce(sum(gc.tickets_refunded),0) refunds,coalesce(sum(gc.refund_value),0) refund_value,
 coalesce(sum(gf.gross),0) gross,coalesce(sum(gf.total_cost),0) costs,coalesce(sum(ga.fans_awarded),0) fans,coalesce(sum(ga.fame_awarded),0) fame,coalesce(sum(ga.skill_awarded),0) skill into d
 from public.npc_industry_tour_dates td join public.npc_industry_plans gp on gp.id=td.gig_plan_id
 left join public.npc_industry_gig_results gr on gr.plan_id=gp.id left join public.npc_industry_gig_finance gf on gf.plan_id=gp.id
 left join public.npc_industry_gig_growth_awards ga on ga.plan_id=gp.id left join public.npc_industry_gig_cancellations gc on gc.plan_id=gp.id where td.tour_plan_id=p.id;
 if d.n<>t.date_count or d.cancelled=0 then return false; end if;
 -- Retain booked fares conservatively: no actual travel execution ledger exists yet.
 select coalesce(sum(base_cost::numeric),0) into travel from public.npc_industry_tour_travel where tour_plan_id=p.id;
 insert into public.npc_industry_skill_awards(plan_id,artist_id,skill_before,skill_after) select p.id,id,current_skill,current_skill from public.npc_industry_artists where id=p.artist_id;
 insert into public.npc_industry_partial_tour_results(plan_id,scheduled_performances,completed_performances,cancelled_performances,tickets_sold,attendance,tickets_refunded,refund_value,gross,gig_costs,travel_costs,fans_awarded,fame_awarded,skill_awarded)
 values(p.id,d.n,d.done,d.cancelled,d.tickets,d.attendance,d.refunds,d.refund_value,d.gross,d.costs,travel,d.fans,d.fame,d.skill);
 update public.npc_industry_plans set status=case when d.done=0 then 'cancelled' else 'completed' end where id=p.id;
 return true;
end;
$$;
revoke all on function public.settle_partial_npc_industry_tour(uuid) from public,anon,authenticated,service_role;
comment on table public.npc_industry_partial_tour_results is 'Simulated partial tour settlement. Gross excludes refunded sales; refunds are informational, not deducted twice. Recorded booked fares retained conservatively; no actual travel execution evidence yet.';
