CREATE FUNCTION public.my_career_level_display(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_level integer; v_enabled boolean; v_preview jsonb;
BEGIN
 SELECT greatest(1,least(100,coalesce(level,1))) INTO v_level FROM public.profiles
 WHERE id=p_profile_id AND user_id=auth.uid() AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Character not owned' USING ERRCODE='42501'; END IF;
 SELECT enabled INTO v_enabled FROM private.career_level_activation WHERE singleton;
 IF NOT coalesce(v_enabled,false) THEN
 RETURN jsonb_build_object('enabled',false,'level',v_level,'max_level',100);
 END IF;
 v_preview:=public.my_career_level_preview(p_profile_id);
 RETURN v_preview||jsonb_build_object('enabled',true,'level',greatest(v_level,(v_preview->>'level')::integer));
END $$;
REVOKE ALL ON FUNCTION public.my_career_level_display(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.my_career_level_display(uuid) TO authenticated;
