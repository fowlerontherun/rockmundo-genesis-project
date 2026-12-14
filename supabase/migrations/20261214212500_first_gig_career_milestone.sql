ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig'));

CREATE OR REPLACE FUNCTION private.capture_first_gig_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.source_type IS DISTINCT FROM 'gig_performance' THEN RETURN NEW; END IF;
 -- Existing careers are reconciled separately. Only reward a newly captured
 -- performance if no earlier verified completed gig exists for the character.
 IF EXISTS (
   SELECT 1 FROM public.gig_performers gp
   JOIN public.gigs g ON g.id=gp.gig_id AND g.band_id=gp.band_id
   JOIN public.gig_outcomes o ON o.gig_id=g.id AND o.band_id=g.band_id
   WHERE gp.profile_id=NEW.profile_id AND g.id<>NEW.source_id
     AND g.status='completed' AND g.cancelled_at IS NULL AND g.result_ready_at IS NOT NULL
     AND gp.lineup_status='performed' AND gp.performed_at IS NOT NULL
     AND o.completed_at>=gp.performed_at
     AND (o.completed_at,g.id)<(NEW.earned_at,NEW.source_id)
 ) THEN RETURN NEW; END IF;
 -- A profile-scoped source key makes concurrent/retried first gigs award once.
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 VALUES(NEW.profile_id,'first_gig',NEW.profile_id,500,NEW.earned_at)
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_first_gig_career_xp() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_first_gig_career_xp ON public.career_xp_events;
CREATE TRIGGER capture_first_gig_career_xp AFTER INSERT ON public.career_xp_events
FOR EACH ROW WHEN (NEW.source_type='gig_performance')
EXECUTE FUNCTION private.capture_first_gig_career_xp();
