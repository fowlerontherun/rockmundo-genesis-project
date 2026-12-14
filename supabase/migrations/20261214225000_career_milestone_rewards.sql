-- Reuse the existing atomic reward grant ledger and wallet accounting.
INSERT INTO public.reward_config(reward_key,xp_amount,ap_amount,cash_amount,player_fame_amount,band_fame_amount)
SELECT 'career_milestone_'||m.level,0,m.ap,0,0,0
FROM (VALUES (10,25),(20,50),(30,75),(40,100),(50,150),(60,200),(70,250),(80,350),(90,500),(100,1000)) m(level,ap)
ON CONFLICT(reward_key) DO NOTHING;

CREATE FUNCTION public.my_career_milestones(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_base integer; v_level integer; v_enabled boolean;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_profile_id AND user_id=auth.uid() AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Character not owned' USING ERRCODE='42501'; END IF;
 SELECT coalesce(enabled,false) INTO v_enabled FROM private.career_level_activation WHERE singleton;
 SELECT preserved_level INTO v_base FROM private.career_level_baselines WHERE profile_id=p_profile_id;
 v_level:=private.career_level_from_ledger(p_profile_id);
 RETURN (SELECT jsonb_agg(jsonb_build_object('level',m.level,'ap',c.ap_amount,
 'status',CASE WHEN g.idempotency_key IS NOT NULL THEN 'claimed'
 WHEN m.level<=coalesce(v_base,1) THEN 'preserved'
 WHEN coalesce(v_enabled,false) AND c.enabled AND m.level<=v_level THEN 'claimable'
 ELSE 'locked' END) ORDER BY m.level)
 FROM generate_series(10,100,10) m(level)
 JOIN public.reward_config c ON c.reward_key='career_milestone_'||m.level
 LEFT JOIN public.reward_grants g ON g.idempotency_key='career-milestone:'||p_profile_id||':'||m.level);
END $$;
REVOKE ALL ON FUNCTION public.my_career_milestones(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.my_career_milestones(uuid) TO authenticated;

CREATE FUNCTION public.claim_career_milestone(p_profile_id uuid,p_level integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_user uuid:=auth.uid(); v_base integer; v_key text; v_grant public.reward_grants%ROWTYPE;
BEGIN
 IF p_level IS NULL OR p_level NOT BETWEEN 10 AND 100 OR mod(p_level,10)<>0 THEN RAISE EXCEPTION 'Invalid career milestone'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=p_profile_id AND user_id=v_user AND deleted_at IS NULL AND died_at IS NULL AND coalesce(is_active,true) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Character not owned or inactive' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.career_level_activation WHERE singleton AND enabled) THEN RAISE EXCEPTION 'Career progression not active'; END IF;
 v_key:='career-milestone:'||p_profile_id||':'||p_level;
 SELECT * INTO v_grant FROM public.reward_grants WHERE idempotency_key=v_key;
 IF FOUND THEN RETURN jsonb_build_object('already_claimed',true,'ap',v_grant.ap_amount,'level',p_level); END IF;
 SELECT preserved_level INTO v_base FROM private.career_level_baselines WHERE profile_id=p_profile_id;
 IF p_level<=coalesce(v_base,1) OR p_level>private.career_level_from_ledger(p_profile_id) THEN RAISE EXCEPTION 'Career milestone not eligible'; END IF;
 PERFORM public._apply_game_reward(v_user,p_profile_id,'career_milestone_'||p_level,v_key,NULL,jsonb_build_object('career_level',p_level));
 SELECT * INTO STRICT v_grant FROM public.reward_grants WHERE idempotency_key=v_key;
 RETURN jsonb_build_object('already_claimed',false,'ap',v_grant.ap_amount,'level',p_level);
END $$;
REVOKE ALL ON FUNCTION public.claim_career_milestone(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_career_milestone(uuid,integer) TO authenticated;
