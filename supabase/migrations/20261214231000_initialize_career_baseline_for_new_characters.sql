CREATE OR REPLACE FUNCTION private.initialize_career_baseline()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO private.career_level_baselines(profile_id,preserved_level,baseline_xp)
 VALUES(NEW.id,1,0) ON CONFLICT(profile_id) DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.initialize_career_baseline() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS initialize_career_baseline ON public.profiles;
CREATE TRIGGER initialize_career_baseline AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.initialize_career_baseline();
