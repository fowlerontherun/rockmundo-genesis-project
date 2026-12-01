-- Read only the caller's own previously recorded UTC activity day.
-- The private implementation is privileged solely to read the protected
-- engagement table; the public RPC is an invoker wrapper.
CREATE SCHEMA IF NOT EXISTS career_resume_private;
REVOKE ALL ON SCHEMA career_resume_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA career_resume_private TO authenticated;

CREATE OR REPLACE FUNCTION career_resume_private.get_player_return_context()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_previous date;
  v_signup date;
  v_kind text := 'hidden';
BEGIN
  IF v_user_id IS NOT NULL THEN
    SELECT (u.created_at AT TIME ZONE 'UTC')::date INTO v_signup
    FROM auth.users u
    WHERE u.id = v_user_id AND u.deleted_at IS NULL AND NOT coalesce(u.is_anonymous, false);

    IF v_signup IS NOT NULL THEN
      SELECT max(d.activity_date) INTO v_previous
      FROM public.player_engagement_days d
      WHERE d.user_id = v_user_id AND d.activity_date < v_today;

      IF v_previous IS NOT NULL AND v_today - v_previous >= 7 THEN
        v_kind := 'returning';
      ELSIF v_previous IS NULL AND v_today - v_signup >= 7 THEN
        -- Older account with no historical tracking: never claim inactivity.
        v_kind := 'established';
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object('kind', v_kind, 'today', v_today, 'previous_day', v_previous);
END;
$$;
REVOKE ALL ON FUNCTION career_resume_private.get_player_return_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION career_resume_private.get_player_return_context() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_player_return_context()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT career_resume_private.get_player_return_context();
$$;
REVOKE ALL ON FUNCTION public.get_player_return_context() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_return_context() TO authenticated;
