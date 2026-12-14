ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance'));

-- Match the existing verified gig quest's settlement boundary and performer evidence.
CREATE OR REPLACE FUNCTION private.capture_gig_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM 'completed' THEN RETURN NEW; END IF;
  INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
  SELECT DISTINCT gp.profile_id,'gig_performance',g.id,200,now()
  FROM public.gigs g
  JOIN public.gig_performers gp ON gp.gig_id=g.id AND gp.band_id=g.band_id
  JOIN public.profiles p ON p.id=gp.profile_id
  JOIN auth.users u ON u.id=p.user_id
  WHERE g.id=NEW.gig_id AND g.status='completed' AND g.cancelled_at IS NULL
    AND g.result_ready_at IS NOT NULL
    AND gp.lineup_status='performed' AND gp.performed_at IS NOT NULL
    AND p.deleted_at IS NULL AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false)
    AND EXISTS (SELECT 1 FROM public.gig_outcomes o WHERE o.gig_id=g.id
      AND o.band_id=g.band_id AND o.completed_at BETWEEN gp.performed_at AND now())
  ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_gig_career_xp() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_gig_career_xp ON public.gig_post_processing;
CREATE TRIGGER capture_gig_career_xp AFTER INSERT OR UPDATE OF status ON public.gig_post_processing
FOR EACH ROW WHEN (NEW.status='completed') EXECUTE FUNCTION private.capture_gig_career_xp();
