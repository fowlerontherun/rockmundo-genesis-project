-- Map legacy fractional progress into the new curve, without awarding
-- historical activities twice or modifying wallets or displayed levels.
CREATE FUNCTION private.reconcile_career_level_baselines()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF EXISTS(SELECT 1 FROM private.career_level_activation WHERE singleton AND enabled) THEN
 RAISE EXCEPTION 'Cannot reconcile baselines after activation'; END IF;
 WITH legacy AS (
 SELECT p.id, greatest(1,least(100,coalesce(p.level,1))) AS lvl,
 greatest(coalesce(w.skill_xp_lifetime,0),coalesce(w.lifetime_xp,0),0)::numeric
 + greatest(coalesce(p.fame,0),0)*0.01
 + 2*coalesce((SELECT sum(greatest(coalesce(s.current_level,0),0))
 FROM public.skill_progress s WHERE s.profile_id=p.id),0) AS xp
 FROM public.profiles p LEFT JOIN public.player_xp_wallet w ON w.profile_id=p.id
 WHERE p.deleted_at IS NULL
 ), fractions AS (
 SELECT id,lvl,CASE WHEN lvl=100 THEN 0 ELSE greatest(0,least(0.999999,
 (xp-(250::numeric/0.15)*(power(1.15::numeric,lvl-1)-1))
 / ((250::numeric/0.15)*(power(1.15::numeric,lvl)-power(1.15::numeric,lvl-1))))) END AS fraction
 FROM legacy
 ), mapped AS (
 SELECT id,lvl,private.career_level_threshold(lvl)+floor(fraction*
 (private.career_level_threshold(least(100,lvl+1))-private.career_level_threshold(lvl)))::bigint AS xp
 FROM fractions
 )
 INSERT INTO private.career_level_baselines(profile_id,preserved_level,baseline_xp)
 SELECT id,lvl,xp FROM mapped
 ON CONFLICT(profile_id) DO UPDATE SET
 preserved_level=greatest(private.career_level_baselines.preserved_level,excluded.preserved_level),
 baseline_xp=greatest(private.career_level_baselines.baseline_xp,excluded.baseline_xp)
 WHERE private.career_level_baselines.preserved_level<excluded.preserved_level
 OR private.career_level_baselines.baseline_xp<excluded.baseline_xp;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION private.reconcile_career_level_baselines() FROM PUBLIC,anon,authenticated;
SELECT private.reconcile_career_level_baselines();
-- Run once more immediately before activation under a reviewed cutover transaction.
-- Historical activity events are not replayed: their contribution overlaps
-- with the existing lifetime wallet and preserved level baseline.
