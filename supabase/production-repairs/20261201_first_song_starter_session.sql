-- Reviewable forward-only repair for #4858. Run on staging before promoting.
-- Reserve the beginner benefit inside the existing authenticated start RPC;
-- settle only that exact server-issued session, after normal recovery/quality/XP.
BEGIN;

CREATE TABLE IF NOT EXISTS private.first_song_starter_receipts (
  user_id uuid PRIMARY KEY,
  profile_id uuid NOT NULL,
  project_id uuid NOT NULL UNIQUE,
  session_id uuid NOT NULL UNIQUE,
  reserved_at timestamptz NOT NULL DEFAULT now(),
  writing_completed_at timestamptz
);
ALTER TABLE private.first_song_starter_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.first_song_starter_receipts FROM PUBLIC, anon, authenticated;

-- Preserve the installed RPC bodies, fail closed on unexpected schema drift.
DO $patch$
DECLARE
  v_def text;
  v_old text;
  v_new text;
BEGIN
  v_def := pg_get_functiondef('public.start_songwriting_session(uuid,uuid,integer,text,text,uuid)'::regprocedure);
  v_old := $anchor$  RETURN jsonb_build_object('session_id', v_session_id, 'activity_id', v_activity_id, 'locked_until', v_end, 'effort_hours', p_effort_hours, 'project_id', p_project_id, 'status', 'in_progress');$anchor$;
  v_new := $replacement$
  -- New accounts only, no prior written songs or completed sessions. A
  -- durable account-level receipt prevents rewards on alternate characters.
  IF COALESCE(v_project.sessions_completed, 0) = 0
     AND v_project.user_id = v_user
     AND EXISTS (SELECT 1 FROM auth.users u
                 WHERE u.id = v_user AND u.created_at >= now() - interval '7 days')
     AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_profile_id
                 AND p.user_id = v_user AND p.deleted_at IS NULL AND p.died_at IS NULL)
     AND NOT EXISTS (SELECT 1 FROM public.songs s WHERE s.user_id = v_user)
     AND NOT EXISTS (SELECT 1 FROM public.songwriting_projects p
                      WHERE p.user_id = v_user AND (p.song_id IS NOT NULL OR p.status IN ('completed','converted')))
     AND NOT EXISTS (SELECT 1 FROM public.songwriting_sessions s
                      WHERE s.user_id = v_user AND s.completed_at IS NOT NULL)
  THEN
    INSERT INTO private.first_song_starter_receipts(user_id, profile_id, project_id, session_id)
    VALUES (v_user, p_profile_id, p_project_id, v_session_id)
    ON CONFLICT (user_id) DO UPDATE SET session_id = EXCLUDED.session_id, reserved_at = now()
      WHERE first_song_starter_receipts.writing_completed_at IS NULL
        AND first_song_starter_receipts.profile_id = EXCLUDED.profile_id
        AND first_song_starter_receipts.project_id = EXCLUDED.project_id
        AND EXISTS (SELECT 1 FROM public.songwriting_sessions prior
                    WHERE prior.id = first_song_starter_receipts.session_id
                      AND prior.status IN ('paused','cancelled'));
  END IF;
  RETURN jsonb_build_object('session_id', v_session_id, 'activity_id', v_activity_id, 'locked_until', v_end, 'effort_hours', p_effort_hours, 'project_id', p_project_id, 'status', 'in_progress');
$replacement$;
  IF strpos(v_def, 'private.first_song_starter_receipts') = 0 THEN
    IF strpos(v_def,v_old) = 0 OR length(v_def)-length(replace(v_def,v_old,'')) <> length(v_old) THEN
      RAISE EXCEPTION 'START_SONGWRITING_SESSION_BODY_DRIFT';
    END IF;
    EXECUTE replace(v_def,v_old,v_new);
  END IF;

  v_def := pg_get_functiondef('public.auto_complete_songwriting_sessions()'::regprocedure);
  IF strpos(v_def, 'private.first_song_starter_receipts') = 0 THEN
    -- Prevent overlapping workers from settling the same expired session.
    v_old := $anchor$AND ss.locked_until <= NOW()
    LOOP$anchor$;
    v_new := $replacement$AND ss.locked_until <= NOW()
        ORDER BY ss.locked_until, ss.id
        FOR UPDATE OF ss SKIP LOCKED
    LOOP$replacement$;
    IF strpos(v_def,v_old) = 0 OR length(v_def)-length(replace(v_def,v_old,'')) <> length(v_old) THEN
      RAISE EXCEPTION 'AUTO_COMPLETE_SESSION_LOCK_BODY_DRIFT';
    END IF;
    v_def := replace(v_def,v_old,v_new);

    v_old := $anchor$        v_completed_count := v_completed_count + 1;$anchor$;
    v_new := $replacement$
        -- Only a receipt created by start_songwriting_session can enable
        -- acceleration. The worker has already calculated ordinary gains,
        -- XP, quality and recovery. The top-up changes completion only.
        UPDATE private.first_song_starter_receipts r
        SET writing_completed_at = now()
        WHERE r.session_id = v_session.session_id
          AND r.project_id = v_session.project_id
          AND r.user_id = v_session.user_id
          AND r.writing_completed_at IS NULL
          AND EXISTS (
            SELECT 1 FROM public.songwriting_sessions ss
            JOIN public.songwriting_projects sp ON sp.id = ss.project_id
            JOIN public.profiles p ON p.id = r.profile_id
            WHERE ss.id = r.session_id AND ss.profile_id = r.profile_id
              AND ss.user_id = r.user_id AND ss.completed_at IS NOT NULL
              AND sp.id = r.project_id AND sp.profile_id = r.profile_id
              AND sp.user_id = r.user_id AND sp.song_id IS NULL
              AND sp.sessions_completed = 1 AND sp.status = 'writing'
              AND p.user_id = r.user_id AND p.deleted_at IS NULL AND p.died_at IS NULL
          )
          AND NOT EXISTS (SELECT 1 FROM public.songs s WHERE s.user_id = r.user_id)
          AND NOT EXISTS (SELECT 1 FROM public.songwriting_projects p
                          WHERE p.user_id = r.user_id AND p.id <> r.project_id
                            AND (p.song_id IS NOT NULL OR p.status IN ('completed','converted')));
        IF FOUND THEN
          UPDATE public.songwriting_sessions
          SET progress_breakdown = COALESCE(progress_breakdown, '{}'::jsonb)
            || jsonb_build_object('starter_music_topup', GREATEST(0,2000-v_new_music_progress),
                                  'starter_lyrics_topup', GREATEST(0,2000-v_new_lyrics_progress))
          WHERE id = v_session.session_id;
          UPDATE public.songwriting_projects
          SET music_progress = 2000, lyrics_progress = 2000,
              is_locked = false, locked_until = NULL, updated_at = now()
          WHERE id = v_session.project_id
          RETURNING music_progress, lyrics_progress INTO v_new_music_progress, v_new_lyrics_progress;
        END IF;

        v_completed_count := v_completed_count + 1;$replacement$;
    IF strpos(v_def,v_old) = 0 OR length(v_def)-length(replace(v_def,v_old,'')) <> length(v_old) THEN
      RAISE EXCEPTION 'AUTO_COMPLETE_SESSION_PROGRESS_BODY_DRIFT';
    END IF;
    EXECUTE replace(v_def,v_old,v_new);
  END IF;
END;
$patch$;
NOTIFY pgrst, 'reload schema';
COMMIT;
