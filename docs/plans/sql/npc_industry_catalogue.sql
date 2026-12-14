create table public.npc_industry_artists (
 id uuid primary key default gen_random_uuid(),
 artist_key text not null unique,
 display_name text not null check(length(trim(display_name))>0),
 genre text not null,
 home_country_code text check(home_country_code ~ '^[A-Z]{2}$'),
 source_url text, source_date date, source_rank integer check(source_rank between 1 and 200),
 identity_type text not null check(identity_type in ('fictional','real')),
 rights_status text not null default 'pending' check(rights_status in ('pending','approved','rejected')),
 enabled boolean not null default false,
 fame integer not null default 0 check(fame between 0 and 10000),
 career_state text not null default 'resting' check(career_state in ('resting','writing','recording','promoting','touring')),
 next_activity_at timestamptz,
 created_at timestamptz not null default now(),
 check(not enabled or (rights_status='approved' and (identity_type='fictional' or (source_url is not null and source_date is not null))))
);
create table public.npc_industry_markets (
 artist_id uuid not null references public.npc_industry_artists(id),
 country_code text not null check(country_code ~ '^[A-Z]{2}$'),
 fans bigint not null default 0 check(fans>=0),
 popularity numeric not null default 0 check(popularity between 0 and 1),
 primary key(artist_id,country_code)
);
create table public.npc_industry_activity_snapshots (
 captured_at timestamptz primary key,
 active_24h integer not null check(active_24h>=0),
 active_7d integer not null check(active_7d>=active_24h),
 active_30d integer not null check(active_30d>=active_7d),
 source text not null check(length(trim(source))>0)
);
create table public.npc_industry_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 dry_run boolean not null default true,
 weekly_gigs integer not null default 160 check(weekly_gigs between 0 and 1000),
 weekly_singles integer not null default 24 check(weekly_singles between 0 and 200),
 weekly_tours integer not null default 5 check(weekly_tours between 0 and 100),
 weekly_albums integer not null default 3 check(weekly_albums between 0 and 100)
);
insert into public.npc_industry_config(singleton) values(true);
create table public.npc_industry_plans (
 id uuid primary key default gen_random_uuid(),
 artist_id uuid not null references public.npc_industry_artists(id),
 idempotency_key text not null unique,
 kind text not null check(kind in ('gig','single','tour','album')),
 scheduled_at timestamptz not null,
 status text not null default 'proposed' check(status in ('proposed','committed','completed','failed','cancelled')),
 created_at timestamptz not null default now()
);
create index npc_industry_plans_due_idx on public.npc_industry_plans(status,scheduled_at);
create index npc_industry_plans_artist_idx on public.npc_industry_plans(artist_id,scheduled_at);
do $$ declare t text; begin
 foreach t in array array['npc_industry_artists','npc_industry_markets','npc_industry_activity_snapshots','npc_industry_config','npc_industry_plans'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on table public.%I from public, anon, authenticated',t);
 execute format('grant select, insert, update on table public.%I to service_role',t);
 end loop;
end $$;
