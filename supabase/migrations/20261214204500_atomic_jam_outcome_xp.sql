-- Jam outcome and wallet payout must commit together, once per participant.
REVOKE INSERT, UPDATE, DELETE ON public.jam_session_outcomes FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "System can insert outcomes" ON public.jam_session_outcomes;

CREATE OR REPLACE FUNCTION public.award_jam_outcome_xp(
 p_session_id uuid, p_profile_id uuid, p_xp integer, p_chemistry integer,
 p_skill_slug text, p_skill_xp integer, p_gifted_song_id uuid, p_rating integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
 v_user uuid;
 v_host uuid;
 v_status text;
 v_outcome public.jam_session_outcomes%ROWTYPE;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED'; END IF;
 IF p_xp IS NULL OR p_xp NOT BETWEEN 1 AND 10000 THEN RAISE EXCEPTION 'Invalid jam XP'; END IF;
 SELECT host_id,status::text INTO v_host,v_status FROM public.jam_sessions WHERE id=p_session_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Jam not found'; END IF;
 IF v_status IS DISTINCT FROM 'active' THEN RAISE EXCEPTION 'Jam not active'; END IF;
 IF v_host IS DISTINCT FROM p_profile_id AND NOT EXISTS (
   SELECT 1 FROM public.jam_session_participants WHERE jam_session_id=p_session_id AND profile_id=p_profile_id
 ) THEN RAISE EXCEPTION 'Not a participant'; END IF;
 SELECT user_id INTO STRICT v_user FROM public.profiles WHERE id=p_profile_id;
 INSERT INTO public.jam_session_outcomes(session_id,participant_id,xp_earned,chemistry_gained,skill_slug,skill_xp_gained,gifted_song_id,performance_rating)
 VALUES(p_session_id,p_profile_id,p_xp,p_chemistry,p_skill_slug,p_skill_xp,p_gifted_song_id,p_rating)
 ON CONFLICT(session_id,participant_id) DO NOTHING RETURNING * INTO v_outcome;
 IF NOT FOUND THEN RETURN NULL; END IF;
 INSERT INTO public.player_xp_wallet(profile_id) VALUES(p_profile_id) ON CONFLICT(profile_id) DO NOTHING;
 UPDATE public.player_xp_wallet SET
 xp_balance=coalesce(xp_balance,0)+p_xp, lifetime_xp=coalesce(lifetime_xp,0)+p_xp,
 skill_xp_balance=coalesce(skill_xp_balance,0)+p_xp, skill_xp_lifetime=coalesce(skill_xp_lifetime,0)+p_xp,
 last_recalculated=now() WHERE profile_id=p_profile_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet'; END IF;
 INSERT INTO public.experience_ledger(profile_id,user_id,activity_type,xp_amount,metadata)
 VALUES(p_profile_id,v_user,'jam_session',p_xp,jsonb_build_object('session_id',p_session_id,'outcome_id',v_outcome.id));
 RETURN to_jsonb(v_outcome);
END $$;
REVOKE ALL ON FUNCTION public.award_jam_outcome_xp(uuid,uuid,integer,integer,text,integer,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.award_jam_outcome_xp(uuid,uuid,integer,integer,text,integer,uuid,integer) TO service_role;
