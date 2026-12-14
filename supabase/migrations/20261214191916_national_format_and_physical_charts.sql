CREATE OR REPLACE FUNCTION public.refresh_national_format_charts(p_day date DEFAULT CURRENT_DATE)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO public,pg_temp AS $$
DECLARE n integer;
BEGIN
 IF p_day IS NULL OR p_day>current_date THEN RAISE EXCEPTION 'Invalid chart date'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('rockmundo:chart:'||p_day::text));
 DELETE FROM public.chart_entries WHERE chart_date=p_day AND country IN (SELECT country FROM public.cities)
 AND (chart_type IN ('record_sales','physical_sales','album_physical') OR chart_type ~ '^(digital_sales|cd_sales|vinyl_sales|cassette_sales|record_sales|physical_sales)_(single|album|ep)$');
 WITH countries AS (SELECT DISTINCT country FROM public.cities WHERE country IS NOT NULL),
 tracks AS (SELECT DISTINCT release_id,song_id FROM public.release_songs WHERE NOT coalesce(is_b_side,false)),
 counts AS (SELECT release_id,count(*) n FROM tracks GROUP BY 1),
 lead AS (SELECT DISTINCT ON (rs.release_id) rs.release_id,rs.song_id FROM public.release_songs rs JOIN public.songs s ON s.id=rs.song_id WHERE NOT coalesce(rs.is_b_side,false) AND s.status='recorded' AND NOT coalesce(s.archived,false) ORDER BY rs.release_id,rs.track_number NULLS LAST,rs.song_id),
 raw AS (
 SELECT r.id release_id,r.title,r.release_type,f.format_type,rs.country,sum(rs.quantity_sold)::numeric units
 FROM public.release_sales rs JOIN public.release_formats f ON f.id=rs.release_format_id JOIN public.releases r ON r.id=f.release_id JOIN countries k ON k.country=rs.country
 WHERE rs.sale_date>=p_day-6 AND rs.sale_date<p_day+1 AND f.format_type IN ('digital','cd','vinyl','cassette') GROUP BY 1,2,3,4,5
 ), expanded AS (
 SELECT raw.*,kind FROM raw CROSS JOIN LATERAL (VALUES (format_type||'_sales'),(CASE WHEN format_type<>'digital' THEN 'record_sales' END),(CASE WHEN format_type<>'digital' THEN 'physical_sales' END)) x(kind) WHERE kind IS NOT NULL
 ), song_rows AS (
 SELECT t.song_id,NULL::uuid release_id,NULL::text title,e.country,e.kind||'_single' chart_type,'song' entry_type,sum(e.units/c.n) units
 FROM expanded e JOIN tracks t ON t.release_id=e.release_id JOIN counts c ON c.release_id=e.release_id WHERE e.release_type='single' GROUP BY 1,2,3,4,5,6
 UNION ALL
 SELECT t.song_id,NULL::uuid,NULL::text,e.country,e.kind,'song',sum(e.units/c.n)
 FROM expanded e JOIN tracks t ON t.release_id=e.release_id JOIN counts c ON c.release_id=e.release_id WHERE e.kind IN ('record_sales','physical_sales') GROUP BY 1,2,3,4,5,6
 ), release_rows AS (
 SELECT l.song_id,e.release_id,e.title,e.country,e.kind||'_'||e.release_type chart_type,'album' entry_type,sum(e.units) units
 FROM expanded e JOIN lead l ON l.release_id=e.release_id WHERE e.release_type IN ('album','ep') GROUP BY 1,2,3,4,5,6
 UNION ALL
 SELECT l.song_id,e.release_id,e.title,e.country,'album_physical','album',sum(e.units)
 FROM expanded e JOIN lead l ON l.release_id=e.release_id WHERE e.release_type='album' AND e.kind='record_sales' GROUP BY 1,2,3,4,5,6
 ), rows AS (SELECT * FROM song_rows UNION ALL SELECT * FROM release_rows),
 ranked AS (SELECT x.*,s.genre,row_number() OVER(PARTITION BY country,chart_type ORDER BY units DESC,coalesce(release_id,song_id)) pos FROM rows x JOIN public.songs s ON s.id=x.song_id WHERE x.units>0 AND s.status='recorded' AND NOT coalesce(s.archived,false))
 INSERT INTO public.chart_entries(song_id,release_id,release_title,country,genre,chart_type,rank,plays_count,weekly_plays,combined_score,chart_date,entry_type,sale_type)
 SELECT song_id,release_id,title,country,genre,chart_type,pos::integer,round(units)::bigint,round(units)::bigint,0,p_day,entry_type,
 CASE WHEN chart_type LIKE 'digital_sales%' THEN 'digital' WHEN chart_type LIKE 'cd_sales%' THEN 'cd' WHEN chart_type LIKE 'vinyl_sales%' THEN 'vinyl' WHEN chart_type LIKE 'cassette_sales%' THEN 'cassette' ELSE 'physical' END
 FROM ranked WHERE pos<=100;
 GET DIAGNOSTICS n=ROW_COUNT;
 PERFORM public.finalize_chart_entries(p_day);
 RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.refresh_national_format_charts(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_national_format_charts(date) TO service_role;
SELECT cron.schedule('refresh-national-format-charts','40 6 * * *','SELECT public.refresh_national_format_charts(current_date);');
