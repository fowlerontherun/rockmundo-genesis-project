-- Disposable fixture only: exact current canonical game date function.
create table public.game_calendar_config (
  real_world_days_per_game_month integer not null,
  real_world_days_per_game_year integer not null,
  is_active boolean not null
);
insert into public.game_calendar_config values (10,120,true);
CREATE OR REPLACE FUNCTION public.rockmundo_game_date_at(_at timestamptz DEFAULT now())
RETURNS TABLE(game_year integer, game_month integer, game_day integer)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_days_per_month numeric := 10;
  v_real_days numeric;
  v_game_days integer;
  v_remaining integer;
BEGIN
  SELECT COALESCE(real_world_days_per_game_month, 10)::numeric
    INTO v_days_per_month
  FROM public.game_calendar_config
  WHERE is_active = true
  LIMIT 1;

  v_days_per_month := GREATEST(1, COALESCE(v_days_per_month, 10));
  v_real_days := GREATEST(
    0,
    EXTRACT(EPOCH FROM (_at - TIMESTAMPTZ '2026-01-01 00:00:00+00')) / 86400.0
  );
  v_game_days := FLOOR(v_real_days * (30.0 / v_days_per_month));

  game_year := FLOOR(v_game_days / 360.0)::integer + 1;
  v_remaining := MOD(v_game_days, 360);
  game_month := FLOOR(v_remaining / 30.0)::integer + 1;
  game_day := MOD(v_remaining, 30) + 1;
  RETURN NEXT;
END;
$$;

