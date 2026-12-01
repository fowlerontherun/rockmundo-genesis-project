-- Shared weekly community goal, derived solely from voluntary Song Spotlight actions.
-- No contribution rows, rewards, wallet changes or personal data are exposed.
CREATE SCHEMA IF NOT EXISTS community_goal_private;
REVOKE ALL ON SCHEMA community_goal_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA community_goal_private TO authenticated;

CREATE OR REPLACE FUNCTION community_goal_private.get_weekly_community_goal()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_week date := date_trunc('week', now() AT TIME ZONE 'UTC')::date;
  v_user uuid := auth.uid();
  v_result jsonb;
BEGIN
  IF v_user IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = v_user AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false)
  ) THEN
    RAISE EXCEPTION 'Sign in to view the community goal' USING ERRCODE = '42501';
  END IF;

  WITH eligible_entries AS (
    SELECT e.id, e.user_id, e.created_at
    FROM public.weekly_song_spotlight_entries e
    JOIN public.songwriting_projects w ON w.id = e.project_id
      AND w.profile_id = e.profile_id AND w.user_id = e.user_id
    JOIN public.profiles p ON p.id = e.profile_id AND p.user_id = e.user_id
    JOIN auth.users u ON u.id = e.user_id
    WHERE e.week_start = v_week AND e.withdrawn_at IS NULL
      AND e.created_at >= (v_week::timestamp AT TIME ZONE 'UTC')
      AND e.created_at < ((v_week + 7)::timestamp AT TIME ZONE 'UTC')
      AND w.status IN ('completed','converted')
      AND p.deleted_at IS NULL AND p.died_at IS NULL
      AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false)
  ), eligible_supporters AS (
    SELECT DISTINCT c.user_id
    FROM public.weekly_song_spotlight_cheers c
    JOIN eligible_entries e ON e.id = c.entry_id
    JOIN auth.users u ON u.id = c.user_id
    WHERE c.active IS TRUE AND c.user_id <> e.user_id
      AND c.created_at >= e.created_at
      AND c.created_at < ((v_week + 7)::timestamp AT TIME ZONE 'UTC')
      AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous,false)
  )
  SELECT jsonb_build_object(
    'week_start', v_week, 'ends_at', v_week + 7,
    'songwriters', (SELECT count(DISTINCT user_id) FROM eligible_entries),
    'supporters', (SELECT count(*) FROM eligible_supporters),
    'songwriter_target', 3, 'supporter_target', 3
  ) INTO v_result;

  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION community_goal_private.get_weekly_community_goal() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION community_goal_private.get_weekly_community_goal() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_weekly_community_goal()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT community_goal_private.get_weekly_community_goal();
$$;
REVOKE ALL ON FUNCTION public.get_weekly_community_goal() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_weekly_community_goal() TO authenticated;
