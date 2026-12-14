CREATE OR REPLACE FUNCTION public.band_international_performance(p_band_id uuid)
RETURNS TABLE(country text,fans bigint,fame numeric,sales bigint,previous_sales bigint,streams bigint,previous_streams bigint,best_rank integer,has_performed boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_authorized_band_member(p_band_id) THEN RAISE EXCEPTION 'Band membership required' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 WITH markets AS (SELECT DISTINCT c.country::text AS name FROM public.cities c WHERE c.country IS NOT NULL),
 fan AS (SELECT f.country::text AS name,sum(f.total_fans)::bigint AS n,max(f.fame)::numeric AS fm,bool_or(f.has_performed) AS performed FROM public.band_country_fans f WHERE f.band_id=p_band_id GROUP BY 1),
 sales_data AS (SELECT s.country::text AS name,coalesce(sum(s.quantity_sold) FILTER(WHERE s.sale_date>=current_date-6),0)::bigint AS now_units,coalesce(sum(s.quantity_sold) FILTER(WHERE s.sale_date<current_date-6),0)::bigint AS prev_units FROM public.release_sales s JOIN public.release_formats rf ON rf.id=s.release_format_id JOIN public.releases r ON r.id=rf.release_id WHERE r.band_id=p_band_id AND s.sale_date>=current_date-13 AND s.sale_date<current_date+1 GROUP BY 1),
 stream_data AS (SELECT a->>'listener_region' AS name,coalesce(sum((a->>'daily_streams')::bigint) FILTER(WHERE c.run_date>=current_date-6),0)::bigint AS now_units,coalesce(sum((a->>'daily_streams')::bigint) FILTER(WHERE c.run_date<current_date-6),0)::bigint AS prev_units FROM public.streaming_release_day_claims c JOIN public.song_releases sr ON sr.id=c.song_release_id JOIN public.songs song ON song.id=sr.song_id CROSS JOIN LATERAL jsonb_array_elements(c.region_breakdown) a WHERE coalesce(sr.band_id,song.band_id)=p_band_id AND c.status='completed' AND c.run_date BETWEEN current_date-13 AND current_date GROUP BY 1),
 ranks AS (SELECT ce.country::text AS name,min(ce.rank)::integer AS pos FROM public.chart_entries ce JOIN public.songs s ON s.id=ce.song_id WHERE s.band_id=p_band_id AND ce.chart_type='combined_single' AND ce.chart_date=current_date GROUP BY 1)
 SELECT m.name,coalesce(f.n,0),coalesce(f.fm,0),coalesce(sa.now_units,0),coalesce(sa.prev_units,0),coalesce(st.now_units,0),coalesce(st.prev_units,0),r.pos,coalesce(f.performed,false)
 FROM markets m LEFT JOIN fan f ON f.name=m.name LEFT JOIN sales_data sa ON sa.name=m.name LEFT JOIN stream_data st ON st.name=m.name LEFT JOIN ranks r ON r.name=m.name
 WHERE coalesce(f.n,0)>0 OR coalesce(sa.now_units,0)+coalesce(sa.prev_units,0)+coalesce(st.now_units,0)+coalesce(st.prev_units,0)>0 OR r.pos IS NOT NULL
 ORDER BY coalesce(sa.now_units,0) DESC,m.name;
END $$;
REVOKE ALL ON FUNCTION public.band_international_performance(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.band_international_performance(uuid) TO authenticated;
