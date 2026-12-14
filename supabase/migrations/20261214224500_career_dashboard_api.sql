CREATE FUNCTION public.my_career_dashboard(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_display jsonb; v_totals jsonb; v_recent jsonb; v_baseline bigint;
BEGIN
 v_display:=public.my_career_level_display(p_profile_id);
 SELECT baseline_xp INTO v_baseline FROM private.career_level_baselines WHERE profile_id=p_profile_id;
 SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.xp DESC,t.source_type),'[]'::jsonb) INTO v_totals
 FROM (SELECT source_type,sum(xp) AS xp,count(*) AS event_count FROM public.career_xp_events WHERE profile_id=p_profile_id GROUP BY source_type) t;
 SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.earned_at DESC,t.source_type,t.source_id),'[]'::jsonb) INTO v_recent
 FROM (SELECT source_type,source_id,xp,earned_at FROM public.career_xp_events WHERE profile_id=p_profile_id ORDER BY earned_at DESC,source_type,source_id LIMIT 20) t;
 RETURN v_display||jsonb_build_object('baseline_xp',coalesce(v_baseline,0),'activity_totals',v_totals,'recent_rewards',v_recent);
END $$;
REVOKE ALL ON FUNCTION public.my_career_dashboard(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.my_career_dashboard(uuid) TO authenticated;
CREATE INDEX career_xp_events_recent_idx ON public.career_xp_events(profile_id,earned_at DESC);
