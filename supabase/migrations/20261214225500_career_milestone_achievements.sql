INSERT INTO public.achievements(slug,name,description,category,icon,rarity,requirements,rewards)
SELECT 'career-level-'||m.l,m.title,'Reach musical career level '||m.l||'.','progression','🏆',m.rarity,
 jsonb_build_object('career_level',m.l),'{}'::jsonb
FROM (VALUES (10,'Bedroom Musician','common'),(20,'Emerging Artist','common'),(30,'Established Musician','uncommon'),(40,'Professional Musician','uncommon'),(50,'Accomplished Artist','rare'),(60,'Veteran Musician','rare'),(70,'Industry Icon','epic'),(80,'Superstar','epic'),(90,'Music Legend','legendary'),(100,'Hall of Fame Legend','legendary')) m(l,title,rarity)
ON CONFLICT(slug) DO NOTHING;

CREATE FUNCTION private.unlock_career_milestone_achievements(p_profile_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_level integer; v_user uuid; v_count integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.career_level_activation WHERE singleton AND enabled) THEN RETURN 0; END IF;
 SELECT user_id INTO v_user FROM public.profiles WHERE id=p_profile_id AND deleted_at IS NULL AND died_at IS NULL;
 IF NOT FOUND OR v_user IS NULL THEN RETURN 0; END IF;
 v_level:=private.career_level_from_ledger(p_profile_id);
 INSERT INTO public.player_achievements(user_id,profile_id,achievement_id,unlocked_at,progress)
 SELECT v_user,p_profile_id,a.id,now(),jsonb_build_object('career_level',m.l)
 FROM generate_series(10,100,10) m(l)
 JOIN public.achievements a ON a.slug='career-level-'||m.l
 WHERE m.l<=v_level
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION private.unlock_career_milestone_achievements(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.capture_career_milestone_achievements()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM private.unlock_career_milestone_achievements(NEW.profile_id);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_career_milestone_achievements() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER capture_career_milestone_achievements AFTER INSERT ON public.career_xp_events
FOR EACH ROW EXECUTE FUNCTION private.capture_career_milestone_achievements();

-- Prevent direct client forgery of these badges without changing unrelated legacy achievement paths.
CREATE FUNCTION private.guard_career_milestone_achievement()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF current_user IN ('authenticated','anon') THEN
  IF TG_OP <> 'INSERT' THEN
   IF EXISTS(SELECT 1 FROM public.achievements WHERE id=OLD.achievement_id AND slug LIKE 'career-level-%') THEN
    RAISE EXCEPTION 'Career achievements are server-managed' USING ERRCODE='42501';
   END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
   IF EXISTS(SELECT 1 FROM public.achievements WHERE id=NEW.achievement_id AND slug LIKE 'career-level-%') THEN
    RAISE EXCEPTION 'Career achievements are server-managed' USING ERRCODE='42501';
   END IF;
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_career_milestone_achievement() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_career_milestone_achievement BEFORE INSERT OR UPDATE OR DELETE ON public.player_achievements
FOR EACH ROW EXECUTE FUNCTION private.guard_career_milestone_achievement();
-- Cutover reconciliation should call the unlock helper for existing characters.
