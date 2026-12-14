create table public.npc_industry_preview_runs (
 id uuid primary key default gen_random_uuid(),
 week_start date not null check(extract(isodow from week_start)=1),
 snapshot_at timestamptz not null references public.npc_industry_activity_snapshots(captured_at),
 policy_revision text not null check(length(trim(policy_revision))>0),
 proposals jsonb not null check(jsonb_typeof(proposals)='array' and jsonb_array_length(proposals)<=200),
 created_at timestamptz not null default now(),
 unique(week_start,snapshot_at,policy_revision)
);
alter table public.npc_industry_preview_runs enable row level security;
revoke all on public.npc_industry_preview_runs from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_preview_runs to service_role;
comment on table public.npc_industry_preview_runs is 'Immutable internal dry-run output, never a booking or release authority. First writer wins for a given input version; no automatic execution.';
