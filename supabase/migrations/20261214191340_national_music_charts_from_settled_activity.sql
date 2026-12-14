CREATE OR REPLACE FUNCTION public.refresh_national_music_charts(p_day date DEFAULT CURRENT_DATE)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO public,pg_temp AS $$
DECLARE n integer;
BEGIN
 IF p_day IS NULL OR p_day>current_date THEN RAISE EXCEPTION 'Invalid chart date'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('rockmundo:chart:'||p_day::text));
 DELETE FROM public.chart_entries WHERE chart_date=p_day AND country IN (SELECT country FROM public.cities) AND chart_type IN ('combined','combined_single','streaming','streaming_single') AND entry_type='song';
 WITH countries AS (SELECT DISTINCT country FROM public.cities WHERE country IS NOT NULL),
 tracks AS (
 SELECT DISTINCT rs.release_id,rs.song_id FROM public.release_songs rs WHERE NOT coalesce(rs.is_b_side,false)
 ), counts AS (SELECT release_id,count(*) n FROM tracks GROUP BY 1),
 sales AS (
 SELECT t.song_id,rs.country,r.release_type,sum(rs.quantity_sold::numeric/c.n) units,0::numeric streams
 FROM public.release_sales rs JOIN public.release_formats f ON f.id=rs.release_format_id
 JOIN public.releases r ON r.id=f.release_id JOIN tracks t ON t.release_id=r.id JOIN counts c ON c.release_id=r.id
 JOIN countries k ON k.country=rs.country
 WHERE rs.sale_date>=p_day-6 AND rs.sale_date<p_day+1 AND f.format_type IN ('digital','cd','vinyl','cassette')
 GROUP BY 1,2,3
 ), stream AS (
 SELECT sr.song_id,k.country,r.release_type,0::numeric units,sum((a->>'daily_streams')::numeric) streams
 FROM public.streaming_release_day_claims c JOIN public.song_releases sr ON sr.id=c.song_release_id
 LEFT JOIN public.releases r ON r.id=sr.release_id
 CROSS JOIN LATERAL jsonb_array_elements(c.region_breakdown) a
 JOIN countries k ON k.country=a->>'listener_region'
 WHERE c.status='completed' AND c.run_date BETWEEN p_day-6 AND p_day
 AND NOT EXISTS (SELECT 1 FROM public.release_songs b WHERE b.release_id=sr.release_id AND b.song_id=sr.song_id AND b.is_b_side)
 GROUP BY 1,2,3
 ), activity AS (SELECT * FROM sales UNION ALL SELECT * FROM stream),
 totals AS (
 SELECT song_id,country,scope,sum(units) units,sum(streams) streams
 FROM activity CROSS JOIN LATERAL (VALUES ('all'),(CASE WHEN release_type='single' THEN 'single' END)) x(scope)
 WHERE scope IS NOT NULL GROUP BY 1,2,3
 ), scored AS (
 SELECT t.song_id,t.country,s.genre, t.streams,round(t.units+floor(t.streams/150))::bigint score,
 CASE WHEN t.scope='single' THEN k.kind||'_single' ELSE k.kind END chart_type,
 CASE WHEN k.kind='streaming' THEN t.streams ELSE round(t.units+floor(t.streams/150)) END metric
 FROM totals t JOIN public.songs s ON s.id=t.song_id CROSS JOIN (VALUES ('streaming'),('combined')) k(kind)
 WHERE s.status='recorded' AND NOT coalesce(s.archived,false)
 ), ranked AS (
 SELECT *,row_number() OVER(PARTITION BY country,chart_type ORDER BY metric DESC,song_id) pos FROM scored WHERE metric>0
 )
 INSERT INTO public.chart_entries(song_id,country,genre,chart_type,rank,plays_count,weekly_plays,combined_score,chart_date,entry_type,sale_type)
 SELECT song_id,country,genre,chart_type,pos::integer,streams::bigint,streams::bigint,CASE WHEN chart_type LIKE 'combined%' THEN score ELSE 0 END,p_day,'song',CASE WHEN chart_type LIKE 'streaming%' THEN 'stream' END
 FROM ranked WHERE pos<=100;
 GET DIAGNOSTICS n=ROW_COUNT;
 PERFORM public.finalize_chart_entries(p_day);
 RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.refresh_national_music_charts(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_national_music_charts(date) TO service_role;
SELECT cron.schedule('refresh-national-music-charts','30 6 * * *','SELECT public.refresh_national_music_charts(current_date);');
