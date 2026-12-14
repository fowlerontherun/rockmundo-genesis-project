ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed'));

CREATE OR REPLACE FUNCTION private.capture_starter_songwriting_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.writing_completed_at IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.songwriting_sessions s JOIN public.profiles p ON p.id=NEW.profile_id
    WHERE s.id=NEW.session_id AND s.project_id=NEW.project_id AND s.profile_id=NEW.profile_id
      AND s.user_id=NEW.user_id AND p.user_id=NEW.user_id AND s.completed_at IS NOT NULL
  ) THEN
    INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
    VALUES(NEW.profile_id,'songwriting_session',NEW.session_id,100,NEW.writing_completed_at)
    ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
  END IF;
  -- The protected drink redemption receipt confirms a converted first song.
  -- Do not award XP just because the starter writing top-up has occurred.
  IF NEW.writing_completed_at IS NOT NULL AND NEW.drink_used_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.songwriting_projects p JOIN public.songs s ON s.id=p.song_id
      WHERE p.id=NEW.project_id AND p.status='converted' AND p.profile_id=NEW.profile_id
        AND p.user_id=NEW.user_id AND s.id=NEW.rehearsed_song_id AND s.songwriting_project_id=p.id
        AND s.profile_id=NEW.profile_id AND s.user_id=NEW.user_id
    ) THEN
    INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
    VALUES(NEW.profile_id,'song_completed',NEW.project_id,250,NEW.drink_used_at)
    ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_starter_songwriting_career_xp() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS capture_starter_songwriting_career_xp ON private.first_song_starter_receipts;
CREATE TRIGGER capture_starter_songwriting_career_xp
AFTER UPDATE OF writing_completed_at,drink_used_at ON private.first_song_starter_receipts
FOR EACH ROW EXECUTE FUNCTION private.capture_starter_songwriting_career_xp();
