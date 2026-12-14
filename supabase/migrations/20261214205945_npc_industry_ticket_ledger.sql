create table public.npc_industry_gig_tickets (
 plan_id uuid primary key references public.npc_industry_gig_proposals(plan_id),
 on_sale_at timestamptz not null,
 capacity integer not null check(capacity>0),
 expected_attendance integer not null check(expected_attendance between 0 and capacity),
 price numeric(10,2) not null check(price between 0 and 10000),
 reference_price numeric(10,2) not null check(reference_price>0),
 tickets_sold integer not null default 0 check(tickets_sold between 0 and capacity),
 last_processed_at timestamptz,
 gross_ticket_value numeric generated always as (tickets_sold*price) stored
);
alter table public.npc_industry_gig_tickets enable row level security;
revoke all on public.npc_industry_gig_tickets from public,anon,authenticated,service_role;
grant select,insert,update on public.npc_industry_gig_tickets to service_role;
create function public.open_npc_industry_ticket_sales(p_plan uuid,p_price numeric,p_reference_price numeric)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; q public.npc_industry_gig_proposals%rowtype;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' or p.status<>'committed' or p.scheduled_at<=statement_timestamp() then return false; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 select * into q from public.npc_industry_gig_proposals where plan_id=p.id;
 if not found or q.starts_at<>p.scheduled_at then return false; end if;
 if not exists(select 1 from public.npc_industry_artists a where a.id=p.artist_id and a.enabled and a.rights_status='approved' and a.retired_at is null) then return false; end if;
 if p_price is null or p_reference_price is null or p_price<0 or p_price>10000 or p_reference_price<0.01 or p_reference_price>10000 then return false; end if;
 insert into public.npc_industry_gig_tickets(plan_id,on_sale_at,capacity,expected_attendance,price,reference_price)
 values(p.id,statement_timestamp(),q.capacity,q.expected_attendance,p_price,p_reference_price) on conflict(plan_id) do nothing;
 return exists(select 1 from public.npc_industry_gig_tickets t where t.plan_id=p.id and t.price=round(p_price,2) and t.reference_price=round(p_reference_price,2));
end;
$$;
create function public.process_npc_industry_ticket_sales()
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer; ts timestamptz:=statement_timestamp();
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 with targets as (
 select t.plan_id,least(t.capacity,floor(t.expected_attendance*least(1.5,power(greatest(0.25,t.price/t.reference_price),-0.65)))) target,
 power(greatest(0,least(1,extract(epoch from ts-t.on_sale_at)/nullif(extract(epoch from p.scheduled_at-t.on_sale_at),0))),1.4-1.05*a.fame::numeric/10000) progress
 from public.npc_industry_gig_tickets t join public.npc_industry_plans p on p.id=t.plan_id
 join public.npc_industry_artists a on a.id=p.artist_id
 join public.npc_industry_gig_proposals q on q.plan_id=p.id
 join public.venues v on v.id=q.venue_id
 where p.status='committed' and p.kind='gig' and p.scheduled_at>t.on_sale_at and p.scheduled_at=q.starts_at
 and a.enabled and a.rights_status='approved' and a.retired_at is null and v.capacity=t.capacity
 and not exists(select 1 from public.gigs g where g.venue_id=q.venue_id and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date and g.status is distinct from 'cancelled')
 ), next_sales as (
 select plan_id,floor(target*progress)::integer cumulative from targets
 )
 update public.npc_industry_gig_tickets t set tickets_sold=greatest(t.tickets_sold,s.cumulative),last_processed_at=ts
 from next_sales s where s.plan_id=t.plan_id and s.cumulative>t.tickets_sold;
 get diagnostics n=row_count; return n;
end;
$$;
revoke all on function public.open_npc_industry_ticket_sales(uuid,numeric,numeric),public.process_npc_industry_ticket_sales() from public,anon,authenticated;
grant execute on function public.open_npc_industry_ticket_sales(uuid,numeric,numeric),public.process_npc_industry_ticket_sales() to service_role;
comment on table public.npc_industry_gig_tickets is 'Simulated ticket counts and gross value only. No real player balances or venue reservations. Initial processing uses neutral genre, promotion and fatigue multipliers.';
