create table public.npc_industry_daily_sales (
 release_id uuid not null references public.npc_industry_releases(id),
 country_code text not null check(country_code ~ '^[A-Z]{2}$'),
 sales_date date not null,
 units_sold integer not null check(units_sold between 0 and 1000000),
 streams integer not null check(streams between 0 and 10000000),
 policy_revision text not null,
 created_at timestamptz not null default now(),
 primary key(release_id,country_code,sales_date)
);
alter table public.npc_industry_daily_sales enable row level security;
revoke all on public.npc_industry_daily_sales from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_daily_sales to service_role;
create index npc_industry_daily_sales_market_idx on public.npc_industry_daily_sales(country_code,sales_date);
comment on table public.npc_industry_daily_sales is 'Internal simulated daily demand ledger; no player chart or financial authority. Only completed release dates and approved markets should be written by a validated server adapter.';
