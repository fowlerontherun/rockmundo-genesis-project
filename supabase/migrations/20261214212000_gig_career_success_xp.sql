CREATE OR REPLACE FUNCTION private.gig_career_xp_amount(p_rating numeric,p_attendance integer,p_capacity integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 200
 + CASE WHEN p_rating>=22 AND p_rating<=25 THEN 250 WHEN p_rating>=18 AND p_rating<22 THEN 100 ELSE 0 END
 + CASE WHEN p_attendance>=50000 THEN 500 WHEN p_attendance>=10000 THEN 250 WHEN p_attendance>=1000 THEN 100 ELSE 0 END
 + CASE WHEN p_capacity>0 AND p_attendance=p_capacity THEN 500 ELSE 0 END
$$;
REVOKE ALL ON FUNCTION private.gig_career_xp_amount(numeric,integer,integer) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.capture_gig_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM 'completed' THEN RETURN NEW; END IF;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT DISTINCT gp.profile_id,'gig_performance',g.id,
 private.gig_career_xp_amount(o.overall_rating::numeric,o.actual_attendance::integer,o.venue_capacity::integer),o.completed_at
 FROM public.gigs g
 JOIN public.gig_performers gp ON gp.gig_id=g.id AND gp.band_id=g.band_id
 JOIN public.profiles p ON p.id=gp.profile_id
 JOIN auth.users u ON u.id=p.user_id
 JOIN LATERAL (
   SELECT x.overall_rating,x.actual_attendance,x.venue_capacity,x.completed_at
   FROM public.gig_outcomes x WHERE x.gig_id=g.id AND x.band_id=g.band_id
   AND x.completed_at BETWEEN gp.performed_at AND now()
   ORDER BY x.completed_at DESC,x.id DESC LIMIT 1
 ) o ON true
 WHERE g.id=NEW.gig_id AND g.status='completed' AND g.cancelled_at IS NULL
 AND g.result_ready_at IS NOT NULL AND gp.lineup_status='performed' AND gp.performed_at IS NOT NULL
 AND p.deleted_at IS NULL AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false)
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_gig_career_xp() FROM PUBLIC,anon,authenticated;

-- Production also has a separate canonical consequences table. Attach the
-- same idempotent collector when present, without creating a parallel worker.
DO $$
BEGIN
 IF to_regclass('public.gig_post_processing_canonical') IS NOT NULL THEN
  EXECUTE 'DROP TRIGGER IF EXISTS capture_gig_career_xp ON public.gig_post_processing_canonical';
  EXECUTE 'CREATE TRIGGER capture_gig_career_xp AFTER INSERT OR UPDATE OF status ON public.gig_post_processing_canonical FOR EACH ROW WHEN (NEW.status=''completed'') EXECUTE FUNCTION private.capture_gig_career_xp()';
 END IF;
END $$;
