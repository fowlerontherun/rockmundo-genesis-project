-- #4858: completed recording outcomes must use the same trusted solo-song
-- rehearsal receipt as booking. This RPC is for the service worker only.
BEGIN;
CREATE OR REPLACE FUNCTION public.get_recording_starter_rehearsal_percent(p_session_id uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM public.recording_sessions s
    JOIN private.first_song_starter_receipts r
      ON r.user_id=s.user_id AND r.profile_id=s.profile_id AND r.rehearsed_song_id=s.song_id
    WHERE s.id=p_session_id AND s.band_id IS NULL
      AND r.writing_completed_at IS NOT NULL AND r.drink_used_at IS NOT NULL
      AND r.drink_used_at<=s.scheduled_start
  ) THEN 100 ELSE 40 END;
$$;
REVOKE ALL ON FUNCTION public.get_recording_starter_rehearsal_percent(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_recording_starter_rehearsal_percent(uuid) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
