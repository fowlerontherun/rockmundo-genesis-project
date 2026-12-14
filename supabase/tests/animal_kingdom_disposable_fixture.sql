-- Standalone disposable PostgreSQL fixture, NOT a production migration.
-- Mirrors only the profile/auth contract required by the candidate.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
grant usage on schema auth to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
    nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;
create table public.profiles (
  id uuid primary key,
  user_id uuid not null,
  is_active boolean not null,
  died_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
create policy fixture_owner_read on public.profiles for select to authenticated
using (user_id=auth.uid());
create function public.current_active_player_profile_id() returns uuid
language sql stable set search_path=public as $$
  select p.id from public.profiles p
  where p.user_id=auth.uid() and coalesce(p.is_active,false)=true and p.died_at is null
  order by p.updated_at desc nulls last,p.created_at desc nulls last,p.id limit 1
$$;
insert into public.profiles(id,user_id,is_active) values
('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',true),
('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002',true),
('10000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001',false);

-- Minimal canonical wellness contract for the companion integration.
alter table public.profiles
  add column happiness integer not null default 72,add column mood integer not null default 70,
  add column stress integer not null default 30,add column overall_wellness integer not null default 70,
  add column health integer not null default 80,add column energy integer not null default 80,
  add column physical_health integer not null default 80,add column sleep_quality integer not null default 72,
  add column nutrition integer not null default 68,add column fitness integer not null default 55,
  add column motivation integer not null default 72,add column fatigue integer not null default 35,
  add column burnout_risk integer not null default 18;
create table public.wellness_activity_catalog(
  id uuid primary key default gen_random_uuid(),slug text unique not null,name text not null,category text not null,
  description text,duration_minutes integer not null,cooldown_hours integer not null,stamina_cost integer not null,
  cost_cents integer not null,stat_effects jsonb not null,is_active boolean not null
);
create table public.wellness_activity_log(
  id uuid primary key default gen_random_uuid(),user_id uuid not null,profile_id uuid not null references public.profiles(id),
  catalog_id uuid not null references public.wellness_activity_catalog(id),catalog_slug text not null,category text not null,
  performed_at timestamptz not null default now(),completed_at timestamptz,cooldown_until timestamptz not null,
  stat_delta jsonb not null,cost_cents integer not null
);
alter table public.wellness_activity_catalog enable row level security;
alter table public.wellness_activity_log enable row level security;
grant select on public.wellness_activity_catalog to authenticated;
grant select,insert on public.wellness_activity_log to authenticated;
create policy fixture_catalog_read on public.wellness_activity_catalog for select using(true);
create policy fixture_log_read on public.wellness_activity_log for select to authenticated using(user_id=auth.uid());
create policy fixture_log_insert on public.wellness_activity_log for insert to authenticated with check(user_id=auth.uid());
