CREATE OR REPLACE FUNCTION public.finalize_chart_entries(p_chart_date date DEFAULT CURRENT_DATE)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_count integer;
BEGIN
  IF p_chart_date IS NULL THEN RAISE EXCEPTION 'Chart date required'; END IF;

  WITH today AS (
    SELECT ce.id, ce.rank, ce.chart_type, ce.country,
           CASE WHEN ce.entry_type = 'album' THEN ce.release_id ELSE ce.song_id END AS identity
    FROM public.chart_entries ce
    WHERE ce.chart_date = p_chart_date
  ), prev_edition AS (
    SELECT t.chart_type, t.country,
           (SELECT max(h.chart_date) FROM public.chart_entries h
             WHERE h.chart_type = t.chart_type AND h.country IS NOT DISTINCT FROM t.country
               AND h.chart_date < p_chart_date) AS prev_date
    FROM (SELECT DISTINCT chart_type, country FROM today) t
  ), calc AS (
    SELECT t.id,
           (SELECT count(DISTINCT h.chart_date) FROM public.chart_entries h
             WHERE h.chart_type = t.chart_type AND h.country IS NOT DISTINCT FROM t.country
               AND h.chart_date <= p_chart_date
               AND (CASE WHEN h.entry_type = 'album' THEN h.release_id ELSE h.song_id END) = t.identity) AS days_on,
           (SELECT min(h.rank) FROM public.chart_entries h
             WHERE h.chart_type = t.chart_type AND h.country IS NOT DISTINCT FROM t.country
               AND h.chart_date = pe.prev_date
               AND (CASE WHEN h.entry_type = 'album' THEN h.release_id ELSE h.song_id END) = t.identity) AS prev_rank,
           t.rank
    FROM today t
    JOIN prev_edition pe ON pe.chart_type = t.chart_type AND pe.country IS NOT DISTINCT FROM t.country
    WHERE t.identity IS NOT NULL
  )
  UPDATE public.chart_entries ce
  SET weeks_on_chart = greatest(1, ceil(c.days_on / 7.0)::integer),
      trend = CASE WHEN c.prev_rank IS NULL THEN 'new'
                   WHEN c.prev_rank > c.rank THEN 'up'
                   WHEN c.prev_rank < c.rank THEN 'down'
                   ELSE 'stable' END,
      trend_change = coalesce(c.prev_rank - c.rank, 0)
  FROM calc c
  WHERE ce.id = c.id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END
$function$;

REVOKE ALL ON FUNCTION public.finalize_chart_entries(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_chart_entries(date) TO service_role;

-- Correct weeks for every stored chart edition (7 chart days = 1 week).
WITH counted AS (
  SELECT id,
         dense_rank() OVER (
           PARTITION BY chart_type, country, CASE WHEN entry_type = 'album' THEN release_id ELSE song_id END
           ORDER BY chart_date
         ) AS days_on
  FROM public.chart_entries
  WHERE (CASE WHEN entry_type = 'album' THEN release_id ELSE song_id END) IS NOT NULL
)
UPDATE public.chart_entries ce
SET weeks_on_chart = greatest(1, ceil(c.days_on / 7.0)::integer)
FROM counted c
WHERE ce.id = c.id AND ce.weeks_on_chart IS DISTINCT FROM greatest(1, ceil(c.days_on / 7.0)::integer);

-- The UK TV chart snapshot rewrites its rows after the main chart run, so finalise again afterwards.
SELECT cron.alter_job(
  (SELECT jobid FROM cron.job WHERE jobname = 'refresh_totp_uk_charts'),
  command := 'SELECT public.totp_refresh_uk_chart_snapshot(current_date); SELECT public.finalize_chart_entries(current_date);'
);