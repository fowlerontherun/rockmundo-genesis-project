-- Match the client career curve and never demote existing characters.
CREATE OR REPLACE FUNCTION public.career_level_for_xp(p_xp numeric)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE
  levels integer[] := ARRAY[1,10,20,30,40,50,60,70,80,90,100];
  thresholds numeric[] := ARRAY[0,10000,40000,100000,200000,350000,550000,800000,1150000,1550000,2000000];
  i integer;
  n integer;
BEGIN
  FOR i IN REVERSE 11..2 LOOP
    FOR n IN REVERSE levels[i]..(levels[i-1]+1) LOOP
      IF coalesce(p_xp,0) >= thresholds[i-1] + floor((n-levels[i-1])*(thresholds[i]-thresholds[i-1])/(levels[i]-levels[i-1])) THEN
        RETURN n;
      END IF;
    END LOOP;
  END LOOP;
  RETURN 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.calculate_profile_overall_level(p_profile_id uuid)
RETURNS integer LANGUAGE plpgsql STABLE SET search_path = public, pg_temp AS $$
DECLARE
  v_xp numeric;
  v_fame numeric;
  v_skills numeric;
  v_previous integer;
BEGIN
  SELECT greatest(coalesce(w.skill_xp_lifetime,0),coalesce(w.lifetime_xp,0))
    INTO v_xp FROM public.player_xp_wallet w WHERE w.profile_id=p_profile_id;
  SELECT p.fame,p.level INTO v_fame,v_previous FROM public.profiles p WHERE p.id=p_profile_id;
  SELECT coalesce(sum(greatest(coalesce(sp.current_level,0),0)),0)
    INTO v_skills FROM public.skill_progress sp WHERE sp.profile_id=p_profile_id;
  RETURN least(100,greatest(1,coalesce(v_previous,1),
    public.career_level_for_xp(greatest(coalesce(v_xp,0),0)+floor(greatest(coalesce(v_fame,0),0)*0.01)+greatest(coalesce(v_skills,0),0)*2)));
END;
$$;

UPDATE public.profiles p SET level=public.calculate_profile_overall_level(p.id)
WHERE p.level IS DISTINCT FROM public.calculate_profile_overall_level(p.id);
