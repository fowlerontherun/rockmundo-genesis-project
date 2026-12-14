CREATE OR REPLACE FUNCTION public.refresh_national_record_certifications()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE n integer;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('rockmundo:national-certifications'));
 WITH sales AS (
 SELECT f.release_id,s.country,sum(s.quantity_sold)::bigint units
 FROM public.release_sales s JOIN public.release_formats f ON f.id=s.release_format_id
 WHERE f.format_type IN ('digital','cd','vinyl','cassette') AND s.quantity_sold>0 AND s.sale_date<=current_date AND NOT coalesce(s.allocation_is_reconstructed,false)
 GROUP BY 1,2
 ), streams AS (
 SELECT sr.release_id,a->>'listener_region' country,sum((a->>'daily_streams')::bigint)::bigint units
 FROM public.streaming_release_day_claims c JOIN public.song_releases sr ON sr.id=c.song_release_id
 CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(c.region_breakdown) a
 WHERE c.status='completed' AND c.run_date<=current_date AND sr.release_id IS NOT NULL
 AND EXISTS (SELECT 1 FROM public.release_songs rs WHERE rs.release_id=sr.release_id AND rs.song_id=sr.song_id)
 AND (a->>'daily_streams')::bigint>0 GROUP BY 1,2
 ), activity AS (
 SELECT coalesce(sa.release_id,st.release_id) rid,coalesce(sa.country,st.country) market,coalesce(sa.units,0) sales,coalesce(st.units,0) streams
 FROM sales sa FULL JOIN streams st ON sa.release_id=st.release_id AND sa.country=st.country
 )
 INSERT INTO public.national_record_certifications(release_id,country,release_type,tier,threshold,sales_at_award,streams_at_award,equivalent_units)
 SELECT a.rid,a.market,r.release_type,k.tier,k.threshold,a.sales,a.streams,a.sales+a.streams/k.streams_per_unit
 FROM activity a JOIN public.releases r ON r.id=a.rid JOIN public.national_record_certification_rules k ON k.country=a.market AND k.release_type=r.release_type
 WHERE r.release_status='released' AND a.sales+a.streams/k.streams_per_unit>=k.threshold
 ON CONFLICT(release_id,country,tier) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $function$

