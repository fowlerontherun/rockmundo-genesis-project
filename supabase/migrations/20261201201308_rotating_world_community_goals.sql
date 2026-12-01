-- Add a featured worldwide goal without changing existing Spotlight progress.
-- The initial Spotlight week is preserved. Starting 7 December the
-- featured goal alternates between Live Music and Song Spotlight.
-- No scoring writes, reward grants, worker changes or city restrictions.

CREATE OR REPLACE FUNCTION community_goal_private.feature_kind(p_week date)
RETURNS text
LANGUAGE sql IMMUTABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT CASE WHEN p_week >= DATE '2026-12-07'
    AND ((p_week - DATE '2026-11-30') / 7) % 2 = 1
    THEN 'live_music' ELSE 'spotlight' END;
$$;
REVOKE ALL ON FUNCTION community_goal_private.feature_kind(date) FROM PUBLIC, anon, authenticated;

-- Use the existing City Scene gig source's performed-lineup and outcome
-- evidence, without its local challenge eligibility, daily affiliation,
-- or point caps. Only a completed performance with a real player counts.
CREATE OR REPLACE FUNCTION community_goal_private.count_live_music_bands(p_week date)
RETURNS bigint
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT count(DISTINCT go.band_id)
  FROM public.gig_outcomes go
  JOIN public.gigs g ON g.id = go.gig_id AND g.band_id = go.band_id
  JOIN public.venues v ON v.id = g.venue_id AND v.city_id IS NOT NULL
  JOIN public.gig_performers gp ON gp.gig_id = g.id AND gp.band_id = g.band_id
  JOIN public.profiles p ON p.id = gp.profile_id
  JOIN auth.users u ON u.id = p.user_id
  WHERE go.completed_at >= (p_week::timestamp AT TIME ZONE 'UTC')
    AND go.completed_at < ((p_week + 7)::timestamp AT TIME ZONE 'UTC')
    AND go.completed_at <= now()
    AND g.status = 'completed' AND g.cancelled_at IS NULL
    AND gp.lineup_status = 'performed' AND gp.performed_at IS NOT NULL
    AND gp.performed_at <= go.completed_at
    AND p.deleted_at IS NULL AND u.deleted_at IS NULL
    AND NOT coalesce(u.is_anonymous,false);
$$;
REVOKE ALL ON FUNCTION community_goal_private.count_live_music_bands(date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION community_goal_private.get_featured_community_goal()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_base jsonb;
  v_week date;
  v_feature jsonb;
  v_source_enabled boolean;
BEGIN
  -- Existing helper checks auth.uid() and live, non-anonymous account.
  v_base := community_goal_private.get_weekly_community_goal();
  v_week := (v_base->>'week_start')::date;
  IF community_goal_private.feature_kind(v_week) = 'live_music' THEN
    SELECT coalesce((
      SELECT enabled FROM public.scene_source_controls
      WHERE action_type = 'gig:verified_performance'
    ),false) INTO v_source_enabled;
    v_feature := jsonb_build_object(
      'kind','live_music','target',3,
      'status',CASE WHEN v_source_enabled THEN 'active' ELSE 'paused' END,
      'bands',CASE WHEN v_source_enabled THEN community_goal_private.count_live_music_bands(v_week) ELSE NULL END
    );
  ELSE
    v_feature := jsonb_build_object('kind','spotlight');
  END IF;
  RETURN v_base || jsonb_build_object('featured',v_feature);
END;
$$;
REVOKE ALL ON FUNCTION community_goal_private.get_featured_community_goal() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION community_goal_private.get_featured_community_goal() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_weekly_community_goal()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT community_goal_private.get_featured_community_goal();
$$;
REVOKE ALL ON FUNCTION public.get_weekly_community_goal() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_weekly_community_goal() TO authenticated;
