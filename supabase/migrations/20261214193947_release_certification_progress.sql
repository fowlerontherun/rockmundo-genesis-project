CREATE OR REPLACE FUNCTION public.get_release_certification_progress(p_release_id uuid)
RETURNS TABLE(country text, sales bigint, streams bigint, equivalent_units bigint, earned_tier text, next_tier text, next_threshold bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE kind text;
BEGIN
 SELECT r.release_type INTO kind FROM public.releases r WHERE r.id=p_release_id AND r.release_status='released' AND auth.uid() IS NOT NULL AND ((r.band_id IS NULL AND r.user_id=auth.uid()) OR public.is_authorized_band_member(r.band_id));
 IF NOT FOUND THEN RAISE EXCEPTION 'Release access required' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 WITH sale_totals AS (
 SELECT s.country market,sum(s.quantity_sold)::bigint units FROM public.release_sales s JOIN public.release_formats f ON f.id=s.release_format_id
 WHERE f.release_id=p_release_id AND f.format_type IN ('digital','cd','vinyl','cassette') AND s.quantity_sold>0 AND s.sale_date<=current_date AND NOT coalesce(s.allocation_is_reconstructed,false) GROUP BY 1
 ), stream_totals AS (
 SELECT a->>'listener_region' market,sum((a->>'daily_streams')::bigint)::bigint units FROM public.streaming_release_day_claims c JOIN public.song_releases sr ON sr.id=c.song_release_id
 CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(c.region_breakdown) a
 WHERE sr.release_id=p_release_id AND c.status='completed' AND c.run_date<=current_date AND (a->>'daily_streams')::bigint>0
 AND EXISTS(SELECT 1 FROM public.release_songs rs WHERE rs.release_id=sr.release_id AND rs.song_id=sr.song_id) GROUP BY 1
 ), markets AS (
 SELECT market FROM sale_totals UNION SELECT market FROM stream_totals UNION SELECT a.country FROM public.national_record_certifications a WHERE a.release_id=p_release_id
 ), totals AS (
 SELECT m.market,coalesce(s.units,0) sold,coalesce(t.units,0) streamed,coalesce(s.units,0)+coalesce(t.units,0)/k.ratio equiv
 FROM markets m LEFT JOIN sale_totals s USING(market) LEFT JOIN stream_totals t USING(market)
 JOIN (SELECT r.country,max(r.streams_per_unit) ratio FROM public.national_record_certification_rules r WHERE r.release_type=kind GROUP BY 1) k ON k.country=m.market
 )
 SELECT t.market,t.sold,t.streamed,t.equiv,a.tier,n.tier,n.threshold FROM totals t
 LEFT JOIN LATERAL (SELECT c.tier,c.threshold FROM public.national_record_certifications c WHERE c.release_id=p_release_id AND c.country=t.market ORDER BY c.threshold DESC LIMIT 1) a ON true
 LEFT JOIN LATERAL (SELECT r.tier,r.threshold FROM public.national_record_certification_rules r WHERE r.country=t.market AND r.release_type=kind AND r.threshold>coalesce(a.threshold,0) ORDER BY r.threshold LIMIT 1) n ON true
 ORDER BY t.equiv DESC,t.market;
END $$;
REVOKE ALL ON FUNCTION public.get_release_certification_progress(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_release_certification_progress(uuid) TO authenticated;
