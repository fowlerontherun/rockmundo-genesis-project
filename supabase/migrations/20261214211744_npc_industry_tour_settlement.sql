create table public.npc_industry_tour_results (
 plan_id uuid primary key references public.npc_industry_tours(plan_id),
 performances integer not null check(performances between 2 and 30),
 tickets_sold bigint not null check(tickets_sold>=0),
 attendance bigint not null check(attendance between 0 and tickets_sold),
 gross numeric not null check(gross>=0),
 gig_costs numeric not null check(gig_costs>=0),
 travel_costs numeric not null check(travel_costs>=0),
 operating_profit numeric generated always as (gross-gig_costs-travel_costs) stored,
 fans_awarded bigint not null check(fans_awarded>=0),
 fame_awarded integer not null check(fame_awarded>=0),
 skill_awarded integer not null check(skill_awarded>=0),
 completed_at timestamptz not null default now()
);
alter table public.npc_industry_tour_results enable row level security;
revoke all on public.npc_industry_tour_results from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_tour_results to service_role;
create function public.complete_npc_industry_tour(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; t public.npc_industry_tours%rowtype; n integer; d record; travel numeric;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'tour' then return false; end if;
 if exists(select 1 from public.npc_industry_tour_results where plan_id=p.id) then return true; end if;
 if p.status<>'committed' or not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 select * into t from public.npc_industry_tours where plan_id=p.id;
 if not found or t.ends_at>statement_timestamp() then return false; end if;
 select count(*) into n from public.npc_industry_tour_dates where tour_plan_id=p.id;
 if n<>t.date_count then return false; end if;
 if exists(select 1 from public.npc_industry_tour_dates td join public.npc_industry_plans gp on gp.id=td.gig_plan_id left join public.npc_industry_gig_results gr on gr.plan_id=gp.id left join public.npc_industry_gig_finance gf on gf.plan_id=gp.id left join public.npc_industry_gig_growth_awards ga on ga.plan_id=gp.id where td.tour_plan_id=p.id and (gp.artist_id<>p.artist_id or gp.status<>'completed' or gr.plan_id is null or gf.plan_id is null or ga.plan_id is null)) then return false; end if;
 select count(*) n,sum(gr.tickets_sold) tickets,sum(gr.attendance) audience,sum(gf.gross) gross,sum(gf.total_cost) costs,sum(ga.fans_awarded) fans,sum(ga.fame_awarded) fame,sum(ga.skill_awarded) skill into d
 from public.npc_industry_tour_dates td join public.npc_industry_gig_results gr on gr.plan_id=td.gig_plan_id join public.npc_industry_gig_finance gf on gf.plan_id=td.gig_plan_id join public.npc_industry_gig_growth_awards ga on ga.plan_id=td.gig_plan_id where td.tour_plan_id=p.id;
 if d.n<>n then return false; end if;
 select coalesce(sum(base_cost::numeric),0) into travel from public.npc_industry_tour_travel where tour_plan_id=p.id;
 -- Child gig rewards are authoritative: no additional tour skill bonus.
 if exists(select 1 from public.npc_industry_skill_awards where plan_id=p.id) then return false; end if;
 insert into public.npc_industry_skill_awards(plan_id,artist_id,skill_before,skill_after)
 select p.id,a.id,a.current_skill,a.current_skill from public.npc_industry_artists a where a.id=p.artist_id;
 insert into public.npc_industry_tour_results(plan_id,performances,tickets_sold,attendance,gross,gig_costs,travel_costs,fans_awarded,fame_awarded,skill_awarded)
 values(p.id,d.n,d.tickets,d.audience,d.gross,d.costs,travel,d.fans,d.fame,d.skill);
 update public.npc_industry_plans set status='completed' where id=p.id;
 return true;
end;
$$;
revoke all on function public.complete_npc_industry_tour(uuid) from public,anon,authenticated;
grant execute on function public.complete_npc_industry_tour(uuid) to service_role;
comment on table public.npc_industry_tour_results is 'Aggregated simulated results only. Travel costs are recorded base fares, not full crew costs. No player or company balance transfers.';
