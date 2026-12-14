-- Reuse the protected contributor snapshot; never infer recipients from current membership.
CREATE OR REPLACE FUNCTION private.settle_band_certification_career_xp(p_release_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT c.profile_id,'cert_'||a.tier,c.release_id,
 CASE a.tier WHEN 'silver' THEN 1000 WHEN 'gold' THEN 2500 WHEN 'platinum' THEN 5000
 WHEN '2x_platinum' THEN 7500 WHEN '5x_platinum' THEN 10000 WHEN 'diamond' THEN 10000 END,
 min(a.awarded_at)
 FROM public.career_release_contributors c
 JOIN private.career_release_contributor_snapshots f ON f.release_id=c.release_id
 JOIN public.releases r ON r.id=c.release_id
 JOIN public.national_record_certifications a ON a.release_id=r.id AND a.release_type=r.release_type
 WHERE r.id=p_release_id AND r.band_id IS NOT NULL AND r.release_status='released'
 AND a.equivalent_units>=a.threshold
 AND a.tier IN ('silver','gold','platinum','2x_platinum','5x_platinum','diamond')
 GROUP BY c.profile_id,c.release_id,a.tier
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION private.settle_band_certification_career_xp(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.capture_band_certification_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM private.settle_band_certification_career_xp(NEW.release_id);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_band_certification_career_xp() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_band_certification_career_xp AFTER INSERT ON public.national_record_certifications
FOR EACH ROW EXECUTE FUNCTION private.capture_band_certification_career_xp();
-- Catch certifications that arrived before contributor attribution was frozen.
CREATE TRIGGER capture_prior_band_certification_career_xp AFTER INSERT ON private.career_release_contributor_snapshots
FOR EACH ROW EXECUTE FUNCTION private.capture_band_certification_career_xp();

-- Release-level charts only: a release-wide snapshot does not prove which
-- individual musician performed a particular track on that release.
CREATE OR REPLACE FUNCTION public.settle_reviewed_band_chart_career_xp(p_chart_date date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF coalesce(auth.jwt()->>'role','') <> 'service_role' THEN
 RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_chart_date IS NULL OR p_chart_date >= (now() AT TIME ZONE 'UTC')::date THEN
 RAISE EXCEPTION 'Chart edition must be from a previous UTC day'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('rockmundo:chart:'||p_chart_date::text));
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT c.profile_id,m.kind,r.id,m.amount,now()
 FROM public.chart_entries e JOIN public.releases r ON r.id=e.release_id
 JOIN public.career_release_contributors c ON c.release_id=r.id
 JOIN private.career_release_contributor_snapshots f ON f.release_id=r.id
 CROSS JOIN (VALUES ('chart_entry',500,100),('chart_top10',1000,10),('chart_number1',2500,1)) m(kind,amount,max_rank)
 WHERE e.chart_date=p_chart_date AND r.band_id IS NOT NULL AND r.release_status='released'
 AND r.release_date < ((p_chart_date+1)::timestamp AT TIME ZONE 'UTC')
 AND e.rank BETWEEN 1 AND m.max_rank
 GROUP BY c.profile_id,m.kind,r.id,m.amount
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.settle_reviewed_band_chart_career_xp(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_reviewed_band_chart_career_xp(date) TO service_role;
