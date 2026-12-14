-- Shadow baseline only: does not change profiles.level or existing wallets.
CREATE TABLE private.career_level_baselines (
 profile_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 preserved_level integer NOT NULL CHECK (preserved_level BETWEEN 1 AND 100),
 baseline_xp bigint NOT NULL CHECK (baseline_xp>=0),
 captured_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.career_level_baselines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.career_level_baselines FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.career_level_threshold(p_level integer)
RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 WITH milestones(l,x) AS (VALUES (1,0),(10,10000),(20,40000),(30,100000),(40,200000),(50,350000),(60,550000),(70,800000),(80,1150000),(90,1550000),(100,2000000)),
 target AS (SELECT greatest(1,least(100,coalesce(p_level,1))) l)
 SELECT a.x+floor((b.x-a.x)::numeric*(t.l-a.l)/greatest(1,b.l-a.l))::bigint
 FROM target t CROSS JOIN LATERAL (SELECT * FROM milestones WHERE l<=t.l ORDER BY l DESC LIMIT 1) a
 CROSS JOIN LATERAL (SELECT * FROM milestones WHERE l>=t.l ORDER BY l LIMIT 1) b
$$;
REVOKE ALL ON FUNCTION private.career_level_threshold(integer) FROM PUBLIC,anon,authenticated;

INSERT INTO private.career_level_baselines(profile_id,preserved_level,baseline_xp)
SELECT id,greatest(1,least(100,coalesce(level,1))),private.career_level_threshold(level)
FROM public.profiles
ON CONFLICT(profile_id) DO NOTHING;

CREATE FUNCTION public.my_career_level_preview(p_profile_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE base bigint; earned bigint; total bigint; lvl integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_profile_id AND user_id=auth.uid() AND deleted_at IS NULL) THEN
 RAISE EXCEPTION 'Character not owned' USING ERRCODE='42501'; END IF;
 SELECT baseline_xp INTO base FROM private.career_level_baselines WHERE profile_id=p_profile_id;
 SELECT coalesce(sum(xp),0) INTO earned FROM public.career_xp_events WHERE profile_id=p_profile_id;
 total:=coalesce(base,0)+earned;
 SELECT max(i) INTO lvl FROM generate_series(1,100) i WHERE private.career_level_threshold(i)<=total;
 RETURN jsonb_build_object('level',lvl,'baseline_xp',coalesce(base,0),'activity_xp',earned,'total_xp',total,'level_start_xp',private.career_level_threshold(lvl),'next_level_xp',CASE WHEN lvl<100 THEN private.career_level_threshold(lvl+1) END,'max_level',100);
END $$;
REVOKE ALL ON FUNCTION public.my_career_level_preview(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.my_career_level_preview(uuid) TO authenticated;
