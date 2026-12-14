create table public.npc_industry_mixed_chart_entries (
 chart_date date not null,
 country text not null check(length(trim(country))>0),
 chart_type text not null check(chart_type in ('combined','combined_single','streaming','streaming_single')),
 rank integer not null check(rank between 1 and 100),
 player_song_id uuid references public.songs(id),
 npc_track_id uuid references public.npc_industry_tracks(id),
 streams bigint not null check(streams>=0),
 combined_score bigint not null check(combined_score>=0),
 created_at timestamptz not null default now(),
 primary key(chart_date,country,chart_type,rank),
 check(num_nonnulls(player_song_id,npc_track_id)=1),
 check(case when chart_type like 'combined%' then combined_score>0 else streams>0 end)
);
create unique index npc_mixed_chart_player_unique on public.npc_industry_mixed_chart_entries(chart_date,country,chart_type,player_song_id) where player_song_id is not null;
create unique index npc_mixed_chart_track_unique on public.npc_industry_mixed_chart_entries(chart_date,country,chart_type,npc_track_id) where npc_track_id is not null;
alter table public.npc_industry_mixed_chart_entries enable row level security;
revoke all on public.npc_industry_mixed_chart_entries from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_mixed_chart_entries to service_role;
comment on table public.npc_industry_mixed_chart_entries is 'Internal mixed chart preview, never authoritative for player rewards. Separate identities and immutable ranks; no writes to existing chart_entries.';
