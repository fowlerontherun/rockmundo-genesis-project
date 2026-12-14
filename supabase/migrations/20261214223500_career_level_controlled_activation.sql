-- Disabled by default; activation requires a reviewed administrative migration.
CREATE TABLE private.career_level_activation (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false
);
ALTER TABLE private.career_level_activation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.career_level_activation FROM PUBLIC,anon,authenticated;
INSERT INTO private.career_level_activation(singleton,enabled) VALUES(true,false);

CREATE FUNCTION private.career_level_from_ledger(p_profile_id uuid)
RETURNS integer LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(max(i),1) FROM generate_series(1,100) i
 WHERE private.career_level_threshold(i) <=
 coalesce((SELECT baseline_xp FROM private.career_level_baselines WHERE profile_id=p_profile_id),0)
 + coalesce((SELECT sum(xp) FROM public.career_xp_events WHERE profile_id=p_profile_id),0)
$$;
REVOKE ALL ON FUNCTION private.career_level_from_ledger(uuid) FROM PUBLIC,anon,authenticated;

-- Keep the existing calculation intact while the activation flag is disabled.
CREATE OR REPLACE FUNCTION public.sync_profile_overall_level(p_profile_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_level integer; v_existing integer; v_enabled boolean;
BEGIN
 IF p_profile_id IS NULL THEN RETURN 1; END IF;
 SELECT level INTO v_existing FROM public.profiles WHERE id=p_profile_id FOR UPDATE;
 IF NOT FOUND THEN RETURN 1; END IF;
 SELECT enabled INTO v_enabled FROM private.career_level_activation WHERE singleton;
 IF coalesce(v_enabled,false) THEN
   v_level:=greatest(1,least(100,greatest(coalesce(v_existing,1),private.career_level_from_ledger(p_profile_id))));
 ELSE
   v_level:=public.calculate_profile_overall_level(p_profile_id);
 END IF;
 UPDATE public.profiles SET level=v_level WHERE id=p_profile_id AND level IS DISTINCT FROM v_level;
 RETURN v_level;
END $$;
REVOKE ALL ON FUNCTION public.sync_profile_overall_level(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.sync_career_level_on_award()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM private.career_level_activation WHERE singleton AND enabled) THEN
 PERFORM public.sync_profile_overall_level(NEW.profile_id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.sync_career_level_on_award() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sync_career_level_on_award AFTER INSERT ON public.career_xp_events
FOR EACH ROW EXECUTE FUNCTION private.sync_career_level_on_award();

-- Final cutover must first reconcile partial progress, levels gained since
-- baseline capture and historical events. No automatic enable or backfill here.
