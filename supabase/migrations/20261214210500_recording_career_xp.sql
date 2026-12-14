ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session'));

CREATE OR REPLACE FUNCTION private.capture_recording_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.funding_evidence NOT IN ('paid','starter_pass') OR NEW.xp_grant_count < 1 THEN RETURN NEW; END IF;
  INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
  SELECT g.profile_id,'recording_session',NEW.session_id,200,NEW.completed_at
  FROM public.recording_xp_grants g
  JOIN public.recording_sessions r ON r.id=g.session_id
  WHERE g.session_id=NEW.session_id AND g.xp_amount>0 AND r.status='completed'
  GROUP BY g.profile_id
  ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_recording_career_xp() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_recording_career_xp ON private.recording_completion_receipts;
CREATE TRIGGER capture_recording_career_xp AFTER INSERT ON private.recording_completion_receipts
FOR EACH ROW EXECUTE FUNCTION private.capture_recording_career_xp();
