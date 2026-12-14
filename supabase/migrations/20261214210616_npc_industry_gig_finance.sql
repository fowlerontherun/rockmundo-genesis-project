create table public.npc_industry_gig_finance (
 plan_id uuid primary key references public.npc_industry_gig_results(plan_id),
 gross numeric(18,2) not null check(gross>=0),
 venue_cost numeric(18,2) not null check(venue_cost>=0),
 production_cost numeric(18,2) not null check(production_cost>=0),
 staffing_cost numeric(18,2) not null check(staffing_cost>=0),
 promotion_cost numeric(18,2) not null check(promotion_cost>=0),
 ticketing_cost numeric(18,2) not null check(ticketing_cost>=0),
 total_cost numeric generated always as (venue_cost+production_cost+staffing_cost+promotion_cost+ticketing_cost) stored,
 operating_profit numeric generated always as (gross-venue_cost-production_cost-staffing_cost-promotion_cost-ticketing_cost) stored,
 settled_at timestamptz not null default now()
);
alter table public.npc_industry_gig_finance enable row level security;
revoke all on public.npc_industry_gig_finance from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_gig_finance to service_role;
create function public.settle_npc_industry_gig_finance(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; g public.npc_industry_gig_results%rowtype; t public.npc_industry_gig_tickets%rowtype; gross_value numeric; c numeric; production_rate numeric;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' or p.status<>'completed' then return false; end if;
 if exists(select 1 from public.npc_industry_gig_finance where plan_id=p.id) then return true; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 select * into g from public.npc_industry_gig_results where plan_id=p.id;
 if not found then return false; end if;
 select * into t from public.npc_industry_gig_tickets where plan_id=p.id;
 if not found or g.capacity<>t.capacity or g.tickets_sold<>t.tickets_sold then return false; end if;
 c:=g.capacity;
 gross_value:=g.tickets_sold*t.price;
 production_rate:=case when c>=30000 then 12 when c>=10000 then 8 when c>=2000 then 5 else 2 end;
 insert into public.npc_industry_gig_finance(plan_id,gross,venue_cost,production_cost,staffing_cost,promotion_cost,ticketing_cost)
 values(p.id,gross_value,round(greatest(100,c*3,gross_value*0.15),2),round(200+c*production_rate,2),round(100+c*2.5,2),round(greatest(50,gross_value*0.08),2),round(gross_value*0.05,2));
 return true;
end;
$$;
revoke all on function public.settle_npc_industry_gig_finance(uuid) from public,anon,authenticated;
grant execute on function public.settle_npc_industry_gig_finance(uuid) to service_role;
comment on table public.npc_industry_gig_finance is 'Simulated GBP-equivalent operating results only; no transfers to player or company accounts. Initial cost policy excludes tax, travel and refunds.';
