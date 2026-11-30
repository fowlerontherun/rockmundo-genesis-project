-- An opt-in weekly showcase. Only the title, genre, and public artist name
-- of finished songwriting projects are revealed, never lyrics or audio.
create table if not exists public.weekly_song_spotlight_entries (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.songwriting_projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  unique (week_start, user_id),
  unique (week_start, project_id)
);

create index if not exists weekly_song_spotlight_week_idx
  on public.weekly_song_spotlight_entries (week_start desc, created_at desc);

create table if not exists public.weekly_song_spotlight_cheers (
  entry_id uuid not null references public.weekly_song_spotlight_entries(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  active boolean not null default true,
  primary key (entry_id, user_id)
);

alter table public.weekly_song_spotlight_entries add column if not exists withdrawn_at timestamptz;
alter table public.weekly_song_spotlight_cheers add column if not exists active boolean not null default true;
alter table public.weekly_song_spotlight_entries enable row level security;
alter table public.weekly_song_spotlight_cheers enable row level security;
revoke all on public.weekly_song_spotlight_entries from public, anon, authenticated;
revoke all on public.weekly_song_spotlight_cheers from public, anon, authenticated;

create or replace function public.get_weekly_song_spotlight()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_week date := date_trunc('week', now() at time zone 'utc')::date;
  v_entries jsonb;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Sign in to view the weekly spotlight';
  end if;

  select count(*) into v_count from public.weekly_song_spotlight_entries
  where week_start = v_week and withdrawn_at is null;

  select coalesce(jsonb_agg(to_jsonb(item) order by item.created_at desc), '[]'::jsonb)
  into v_entries
  from (
    select e.id, w.title,
      coalesce(nullif(w.genres[1], ''), 'Original') as genre,
      coalesce(nullif(trim(p.display_name), ''), 'RockMundo artist') as artist_name,
      e.created_at,
      (select count(*) from public.weekly_song_spotlight_cheers c where c.entry_id = e.id and c.active and c.created_at >= e.created_at) as cheers,
      exists (select 1 from public.weekly_song_spotlight_cheers c
              where c.entry_id = e.id and c.user_id = v_user_id
                and c.active and c.created_at >= e.created_at) as cheered_by_me,
      e.user_id = v_user_id as mine
    from public.weekly_song_spotlight_entries e
    join public.songwriting_projects w on w.id = e.project_id
    join public.profiles p on p.id = e.profile_id
    where e.week_start = v_week and e.withdrawn_at is null
    order by e.created_at desc
    limit 100
  ) item;

  return jsonb_build_object(
    'week_start', v_week, 'ends_at', v_week + 7,
    'entry_count', v_count, 'entries', v_entries
  );
end;
$$;

create or replace function public.join_weekly_song_spotlight(p_profile_id uuid, p_project_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_week date := date_trunc('week', now() at time zone 'utc')::date;
  v_entry_id uuid;
begin
  if v_user_id is null then raise exception 'Sign in to enter the spotlight'; end if;

  if not exists (
    select 1 from public.songwriting_projects w
    join public.profiles p on p.id = w.profile_id
    where w.id = p_project_id and w.profile_id = p_profile_id
      and w.user_id = v_user_id and p.user_id = v_user_id
      and w.status in ('completed', 'converted')
  ) then
    raise exception 'Choose one of your finished songwriting projects';
  end if;

  insert into public.weekly_song_spotlight_entries (week_start, user_id, profile_id, project_id)
  values (v_week, v_user_id, p_profile_id, p_project_id)
  on conflict (week_start, user_id) do update
  set profile_id = excluded.profile_id,
      project_id = excluded.project_id,
      created_at = now(),
      withdrawn_at = null
  where weekly_song_spotlight_entries.withdrawn_at is not null
  returning id into v_entry_id;

  if v_entry_id is null then
    raise exception 'You have already entered this week. Withdraw first to change songs.';
  end if;
  return v_entry_id;
end;
$$;

create or replace function public.leave_weekly_song_spotlight()
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in to manage your entry'; end if;
  update public.weekly_song_spotlight_entries e
  set withdrawn_at = now()
  where e.user_id = v_user_id
    and e.withdrawn_at is null
    and e.week_start = date_trunc('week', now() at time zone 'utc')::date;
  return found;
end;
$$;

create or replace function public.set_weekly_song_spotlight_cheer(p_entry_id uuid, p_cheered boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner_id uuid;
begin
  if v_user_id is null then raise exception 'Sign in to cheer a song'; end if;
  select e.user_id into v_owner_id from public.weekly_song_spotlight_entries e
  where e.id = p_entry_id
    and e.withdrawn_at is null
    and e.week_start = date_trunc('week', now() at time zone 'utc')::date;
  if v_owner_id is null then raise exception 'This entry is no longer open'; end if;
  if v_owner_id = v_user_id then raise exception 'You cannot cheer your own song'; end if;

  if coalesce(p_cheered, false) then
    insert into public.weekly_song_spotlight_cheers (entry_id, user_id, active, created_at)
    values (p_entry_id, v_user_id, true, now())
    on conflict (entry_id, user_id) do update
    set active = true, created_at = now();
  else
    update public.weekly_song_spotlight_cheers
    set active = false
    where entry_id = p_entry_id and user_id = v_user_id;
  end if;
  return coalesce(p_cheered, false);
end;
$$;

-- No direct client reads/writes: only narrowly scoped, auth-checked RPCs.
revoke all on function public.get_weekly_song_spotlight() from public, anon, authenticated;
revoke all on function public.join_weekly_song_spotlight(uuid, uuid) from public, anon, authenticated;
revoke all on function public.leave_weekly_song_spotlight() from public, anon, authenticated;
revoke all on function public.set_weekly_song_spotlight_cheer(uuid, boolean) from public, anon, authenticated;
grant execute on function public.get_weekly_song_spotlight() to authenticated;
grant execute on function public.join_weekly_song_spotlight(uuid, uuid) to authenticated;
grant execute on function public.leave_weekly_song_spotlight() to authenticated;
grant execute on function public.set_weekly_song_spotlight_cheer(uuid, boolean) to authenticated;
