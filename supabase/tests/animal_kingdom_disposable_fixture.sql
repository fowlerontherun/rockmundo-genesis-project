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
