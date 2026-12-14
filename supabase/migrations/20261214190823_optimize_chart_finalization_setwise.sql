CREATE OR REPLACE FUNCTION public.finalize_chart_entries(p_chart_date date DEFAULT CURRENT_DATE)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_count integer;
BEGIN
 IF p_chart_date IS NULL THEN RAISE EXCEPTION 'Chart date required'; END IF;
 WITH today AS MATERIALIZED (
 SELECT id, rank, chart_type, country, CASE WHEN entry_type='album' THEN release_id ELSE song_id END AS identity
 FROM public.chart_entries WHERE chart_date=p_chart_date
 ), scopes AS (SELECT DISTINCT chart_type,country FROM today),
 history AS MATERIALIZED (
 SELECT h.chart_type,h.country,h.chart_date,h.rank,CASE WHEN h.entry_type='album' THEN h.release_id ELSE h.song_id END AS identity
 FROM public.chart_entries h JOIN scopes s ON h.chart_type=s.chart_type AND h.country IS NOT DISTINCT FROM s.country
 WHERE h.chart_date<=p_chart_date
 ), editions AS (
 SELECT chart_type,country,max(chart_date) FILTER(WHERE chart_date<p_chart_date) prev_date FROM history GROUP BY 1,2
 ), totals AS (
 SELECT h.chart_type,h.country,h.identity,count(DISTINCT h.chart_date) days_on,
 min(h.rank) FILTER(WHERE h.chart_date=e.prev_date) prev_rank
 FROM history h JOIN editions e ON h.chart_type=e.chart_type AND h.country IS NOT DISTINCT FROM e.country
 GROUP BY 1,2,3
 )
 UPDATE public.chart_entries ce SET weeks_on_chart=greatest(1,ceil(a.days_on/7.0)::integer),
 trend=CASE WHEN a.prev_rank IS NULL THEN 'new' WHEN a.prev_rank>t.rank THEN 'up' WHEN a.prev_rank<t.rank THEN 'down' ELSE 'stable' END,
 trend_change=coalesce(a.prev_rank-t.rank,0)
 FROM today t JOIN totals a ON t.chart_type=a.chart_type AND t.country IS NOT DISTINCT FROM a.country AND t.identity=a.identity
 WHERE ce.id=t.id;
 GET DIAGNOSTICS v_count=ROW_COUNT; RETURN v_count;
END $$;
REVOKE EXECUTE ON FUNCTION public.finalize_chart_entries(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_chart_entries(date) TO service_role;
