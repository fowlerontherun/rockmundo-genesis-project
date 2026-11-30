-- The old completion trigger silently created a song when the writing meter
-- completed, while the current final-polish RPC expects to create/link the
-- canonical catalogue song only after the player's explicit decision.
-- Preserve every existing song: no DELETE, no score recalculation, no XP write.
DO $migration$
DECLARE
  v_trigger_definition text;
BEGIN
  SELECT pg_get_triggerdef(t.oid) INTO v_trigger_definition
  FROM pg_trigger t
  WHERE t.tgrelid = 'public.songwriting_projects'::regclass
    AND t.tgname = 'on_songwriting_project_completed'
    AND NOT t.tgisinternal;

  IF v_trigger_definition IS NOT NULL THEN
    IF v_trigger_definition NOT LIKE '%EXECUTE FUNCTION create_song_from_completed_project()%' THEN
      RAISE EXCEPTION 'songwriting_legacy_completion_trigger_changed_review_required';
    END IF;
    DROP TRIGGER on_songwriting_project_completed ON public.songwriting_projects;
  END IF;
END;
$migration$;

-- Historical projects already have catalogue songs created by the old
-- trigger. Link only an unambiguous, same-account AND same-character match.
-- Multiple matches remain untouched for a manual ownership/quality review.
WITH unique_matches AS (
  SELECT p.id AS project_id,
         (array_agg(s.id ORDER BY s.created_at, s.id))[1] AS existing_song_id
  FROM public.songwriting_projects p
  JOIN public.songs s ON s.songwriting_project_id = p.id
  WHERE p.status = 'completed'
    AND p.song_id IS NULL
    AND p.profile_id IS NOT NULL
  GROUP BY p.id, p.user_id, p.profile_id
  HAVING count(*) = 1
     AND bool_and(s.user_id = p.user_id AND s.profile_id = p.profile_id)
)
UPDATE public.songwriting_projects p
SET song_id = m.existing_song_id,
    status = 'converted',
    is_locked = false,
    locked_until = NULL
FROM unique_matches m
WHERE p.id = m.project_id
  AND p.song_id IS NULL
  AND p.status = 'completed';

-- An ambiguous legacy project cannot silently pick an arbitrary song on a
-- subsequent completion attempt. This private trigger applies to both normal
-- and skip-polish RPCs, without introducing a new publicly executable RPC.
CREATE OR REPLACE FUNCTION private.rockmundo_guard_ambiguous_songwriting_conversion()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, private, pg_temp
AS $function$
BEGIN
  IF NEW.status = 'converted'
     AND OLD.status IS DISTINCT FROM 'converted'
     AND (SELECT count(*) FROM public.songs WHERE songwriting_project_id = NEW.id) > 1
  THEN
    RAISE EXCEPTION 'MULTIPLE_SONGS_FOR_WRITING_PROJECT_CONTACT_SUPPORT';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.rockmundo_guard_ambiguous_songwriting_conversion() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_ambiguous_songwriting_conversion ON public.songwriting_projects;
CREATE TRIGGER guard_ambiguous_songwriting_conversion
BEFORE UPDATE OF status, song_id ON public.songwriting_projects
FOR EACH ROW
WHEN (NEW.status = 'converted')
EXECUTE FUNCTION private.rockmundo_guard_ambiguous_songwriting_conversion();
