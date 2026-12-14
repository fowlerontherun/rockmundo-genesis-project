ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed'));

-- Explicit service-only settlement; do not trust client-writable report triggers.
CREATE OR REPLACE FUNCTION public.settle_tour_career_xp(p_tour_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_count integer; v_completed_at timestamptz;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED'; END IF;
 SELECT r.completed_at INTO v_completed_at FROM public.tour_completion_reports r
 JOIN public.tours t ON t.id=r.tour_id
 WHERE r.tour_id=p_tour_id AND t.status='completed' AND r.completed_at<=now();
 IF NOT FOUND THEN RETURN 0; END IF;
 IF EXISTS (SELECT 1 FROM public.gigs g WHERE g.tour_id=p_tour_id
   AND g.status NOT IN ('completed','cancelled')) THEN RETURN 0; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT e.profile_id,'tour_completed',p_tour_id,
 CASE WHEN count(*)>=30 THEN 5000 WHEN count(*)>=20 THEN 3000
      WHEN count(*)>=10 THEN 2000 ELSE 1000 END,v_completed_at
 FROM public.career_xp_events e
 JOIN public.gigs g ON g.id=e.source_id
 JOIN public.tours t ON t.id=g.tour_id AND t.band_id=g.band_id
 WHERE e.source_type='gig_performance' AND g.tour_id=p_tour_id
 AND g.status='completed' AND g.cancelled_at IS NULL AND e.earned_at<=v_completed_at
 GROUP BY e.profile_id HAVING count(*)>=5
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.settle_tour_career_xp(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_tour_career_xp(uuid) TO service_role;
