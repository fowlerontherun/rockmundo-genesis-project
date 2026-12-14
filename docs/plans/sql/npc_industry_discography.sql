create table public.npc_industry_tracks (
 id uuid primary key default gen_random_uuid(),
 artist_id uuid not null references public.npc_industry_artists(id),
 track_key text not null unique,
 title text not null check(length(trim(title)) between 1 and 160),
 quality integer not null check(quality between 0 and 100),
 created_at timestamptz not null default now(),
 unique(id,artist_id)
);
create unique index npc_industry_tracks_artist_title_idx on public.npc_industry_tracks(artist_id,lower(trim(title)));
create table public.npc_industry_releases (
 id uuid primary key default gen_random_uuid(),
 artist_id uuid not null references public.npc_industry_artists(id),
 plan_id uuid not null unique references public.npc_industry_plans(id),
 title text not null check(length(trim(title)) between 1 and 160),
 kind text not null check(kind in ('single','album')),
 scheduled_at timestamptz not null,
 released_at timestamptz,
 created_at timestamptz not null default now(),
 unique(id,artist_id),
 check(released_at is null or released_at>=scheduled_at)
);
create table public.npc_industry_release_tracks (
 release_id uuid not null,
 artist_id uuid not null,
 track_id uuid not null,
 position integer not null check(position between 1 and 30),
 primary key(release_id,position),
 unique(release_id,track_id),
 foreign key(release_id,artist_id) references public.npc_industry_releases(id,artist_id),
 foreign key(track_id,artist_id) references public.npc_industry_tracks(id,artist_id)
);
create index npc_industry_releases_artist_idx on public.npc_industry_releases(artist_id,scheduled_at);
create index npc_industry_release_tracks_track_idx on public.npc_industry_release_tracks(track_id,artist_id);
do $$ declare t text; begin
 foreach t in array array['npc_industry_tracks','npc_industry_releases','npc_industry_release_tracks'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on table public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select,insert,update on table public.%I to service_role',t);
 end loop;
end $$;
comment on table public.npc_industry_releases is 'Internal simulated discography only; no live chart or finance authority. Release writer must verify plan ownership, type, lifecycle and track count transactionally before publication.';
