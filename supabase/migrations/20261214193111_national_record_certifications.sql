CREATE TABLE public.national_record_certification_rules (
 country text NOT NULL, release_type text NOT NULL CHECK(release_type IN ('single','ep','album')),
 tier text NOT NULL CHECK(tier IN ('silver','gold','platinum','2x_platinum','5x_platinum','diamond')),
 threshold bigint NOT NULL CHECK(threshold>0), streams_per_unit integer NOT NULL CHECK(streams_per_unit>0),
 PRIMARY KEY(country,release_type,tier)
);
ALTER TABLE public.national_record_certification_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.national_record_certification_rules FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.national_record_certification_rules TO authenticated;
GRANT ALL ON public.national_record_certification_rules TO service_role;
CREATE POLICY certification_rules_read ON public.national_record_certification_rules FOR SELECT TO authenticated USING(true);
INSERT INTO public.national_record_certification_rules
SELECT country,kind,tier, greatest(1000,round(greatest(1000,coalesce(pop,0))/18530225.0*base/1000)*1000)::bigint*multiple, ratio
FROM (SELECT c.country,sum(greatest(c.population,0)) pop FROM public.cities c WHERE c.country IS NOT NULL GROUP BY 1) markets
CROSS JOIN (VALUES ('single',200000,150),('ep',30000,750),('album',60000,1500)) k(kind,base,ratio)
CROSS JOIN (VALUES ('silver',1),('gold',2),('platinum',3),('2x_platinum',6),('5x_platinum',15),('diamond',30)) t(tier,multiple);
CREATE TABLE public.national_record_certifications (
 release_id uuid NOT NULL REFERENCES public.releases(id) ON DELETE CASCADE,
 country text NOT NULL, release_type text NOT NULL, tier text NOT NULL,
 threshold bigint NOT NULL CHECK(threshold>0), sales_at_award bigint NOT NULL CHECK(sales_at_award>=0),
 streams_at_award bigint NOT NULL CHECK(streams_at_award>=0), equivalent_units bigint NOT NULL CHECK(equivalent_units>=threshold),
 awarded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(release_id,country,tier),
 FOREIGN KEY(country,release_type,tier) REFERENCES public.national_record_certification_rules(country,release_type,tier)
);
ALTER TABLE public.national_record_certifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.national_record_certifications FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.national_record_certifications TO authenticated;
GRANT ALL ON public.national_record_certifications TO service_role;
CREATE POLICY certifications_member_read ON public.national_record_certifications FOR SELECT TO authenticated USING(
 EXISTS (SELECT 1 FROM public.releases r WHERE r.id=release_id AND (r.user_id=(SELECT auth.uid()) OR public.is_authorized_band_member(r.band_id)))
);
CREATE OR REPLACE FUNCTION public.refresh_national_record_certifications()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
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
 AND EXISTS (SELECT 1 FROM public.release_songs rs WHERE rs.release_id=sr.release_id AND rs.song_id=sr.song_id AND NOT coalesce(rs.is_b_side,false))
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
END $$;
REVOKE ALL ON FUNCTION public.refresh_national_record_certifications() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_national_record_certifications() TO service_role;
SELECT cron.schedule('refresh-national-record-certifications','50 6 * * *','SELECT public.refresh_national_record_certifications();');
