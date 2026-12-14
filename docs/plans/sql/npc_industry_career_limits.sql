alter table public.npc_industry_artists
 add column max_skill integer not null default 85 check(max_skill between 1 and 100),
 add column current_skill integer not null default 0,
 add column career_started_at timestamptz not null default now(),
 add column max_career_days integer not null default 10950 check(max_career_days between 1 and 36500),
 add column tour_frequency_days integer not null default 180 check(tour_frequency_days between 1 and 36500),
 add column last_tour_at timestamptz,
 add column retired_at timestamptz,
 add constraint npc_industry_skill_cap check(current_skill between 0 and max_skill),
 add constraint npc_industry_retirement_disabled check(retired_at is null or (not enabled and retired_at>=career_started_at));
comment on column public.npc_industry_artists.max_skill is 'Normalized NPC-only skill ceiling, not player XP.';
comment on column public.npc_industry_artists.max_career_days is 'Elapsed simulation calendar days from career_started_at, not from import date unless unset.';
comment on column public.npc_industry_artists.tour_frequency_days is 'Base minimum days between tour starts; lifecycle policy increases interval as career ages.';
