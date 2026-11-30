-- One private, opt-in answer per account per UTC week. No personal text,
-- IP addresses, session details, XP rewards, or profile identifiers.
create table if not exists public.player_feedback_pulses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  answer text not null check (answer in (
    'more_players', 'clearer_goals', 'faster_progress', 'fix_bugs',
    'better_vip', 'more_creativity', 'all_good', 'other'
  )),
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create index if not exists player_feedback_pulses_week_idx
  on public.player_feedback_pulses (week_start desc, answer);

alter table public.player_feedback_pulses enable row level security;
revoke all on public.player_feedback_pulses from public, anon, authenticated;

create or replace function public.get_player_feedback_pulse_status()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_week date := date_trunc('week', now() at time zone 'utc')::date;
  v_answer text;
begin
  if v_user_id is null then
    raise exception 'Sign in to give feedback';
  end if;
  select p.answer into v_answer
  from public.player_feedback_pulses p
  where p.user_id = v_user_id and p.week_start = v_week;

  return jsonb_build_object('week_start', v_week, 'answer', v_answer);
end;
$$;

create or replace function public.submit_player_feedback_pulse(p_answer text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Sign in to give feedback';
  end if;
  if p_answer is null or p_answer not in (
    'more_players', 'clearer_goals', 'faster_progress', 'fix_bugs',
    'better_vip', 'more_creativity', 'all_good', 'other'
  ) then
    raise exception 'Choose a valid feedback option';
  end if;

  insert into public.player_feedback_pulses (user_id, week_start, answer)
  values (v_user_id, date_trunc('week', now() at time zone 'utc')::date, p_answer)
  on conflict (user_id, week_start) do nothing;

  return found;
end;
$$;

-- Aggregate-only admin view: no individual player names or answers exposed.
create or replace function public.admin_get_player_feedback_pulse_stats()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_week date := date_trunc('week', now() at time zone 'utc')::date;
  v_reasons jsonb;
  v_weeks jsonb;
  v_total integer;
  v_this_week integer;
begin
  if v_user_id is null or not public.has_role(v_user_id, 'admin'::public.app_role) then
    raise exception 'Admin access required';
  end if;

  select count(*) into v_total
  from public.player_feedback_pulses where week_start >= v_week - 49;
  select count(*) into v_this_week
  from public.player_feedback_pulses where week_start = v_week;

  select coalesce(jsonb_agg(jsonb_build_object('answer', t.answer, 'count', t.n)
    order by t.n desc), '[]'::jsonb) into v_reasons
  from (
    select answer, count(*) as n from public.player_feedback_pulses
    where week_start >= v_week - 49
    group by answer
  ) t;

  select coalesce(jsonb_agg(jsonb_build_object('week_start', t.week_start, 'count', t.n)
    order by t.week_start desc), '[]'::jsonb) into v_weeks
  from (
    select week_start, count(*) as n from public.player_feedback_pulses
    where week_start >= v_week - 49
    group by week_start
  ) t;

  return jsonb_build_object(
    'week_start', v_week, 'this_week', v_this_week,
    'last_eight_weeks', v_total, 'by_reason', v_reasons, 'by_week', v_weeks
  );
end;
$$;

revoke all on function public.get_player_feedback_pulse_status() from public, anon, authenticated;
revoke all on function public.submit_player_feedback_pulse(text) from public, anon, authenticated;
revoke all on function public.admin_get_player_feedback_pulse_stats() from public, anon, authenticated;
grant execute on function public.get_player_feedback_pulse_status() to authenticated;
grant execute on function public.submit_player_feedback_pulse(text) to authenticated;
grant execute on function public.admin_get_player_feedback_pulse_stats() to authenticated;
