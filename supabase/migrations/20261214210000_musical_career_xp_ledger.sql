-- Collect verified musical experience independently of spendable XP.
-- Deliberately shadow-only until historic credits and UI cutover are validated.
CREATE TABLE IF NOT EXISTS public.career_xp_events (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('band_rehearsal')),
  source_id uuid NOT NULL,
  xp integer NOT NULL CHECK (xp BETWEEN 1 AND 10000),
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, source_type, source_id)
);
ALTER TABLE public.career_xp_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.career_xp_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.career_xp_events TO authenticated;
CREATE POLICY career_xp_read_own ON public.career_xp_events FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=profile_id AND p.user_id=(SELECT auth.uid())));

-- A trusted receipt is inserted only after completion settlement. Use the
-- existing eligible-recipient records, not the current band roster.
CREATE OR REPLACE FUNCTION private.capture_rehearsal_career_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.funding_verified IS DISTINCT FROM true THEN RETURN NEW; END IF;
  INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
  SELECT rewards.profile_id,'band_rehearsal',r.id,
    greatest(25,least(300,round(extract(epoch FROM (r.scheduled_end-r.scheduled_start))/3600*50)::integer)),
    NEW.completed_at
  FROM public.band_rehearsals r
  JOIN public.band_rehearsal_learning_rewards rewards ON rewards.rehearsal_id=r.id
  WHERE r.id=NEW.rehearsal_id AND r.status='completed'
    AND r.scheduled_end-r.scheduled_start BETWEEN interval '30 minutes' AND interval '6 hours'
    AND rewards.xp_awarded>0
  ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.capture_rehearsal_career_xp() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS capture_rehearsal_career_xp ON private.rehearsal_completion_receipts;
CREATE TRIGGER capture_rehearsal_career_xp AFTER INSERT ON private.rehearsal_completion_receipts
FOR EACH ROW EXECUTE FUNCTION private.capture_rehearsal_career_xp();

CREATE OR REPLACE FUNCTION public.my_career_xp(p_profile_id uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT coalesce(sum(e.xp),0)::bigint FROM public.career_xp_events e
  WHERE e.profile_id=p_profile_id AND EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id=p_profile_id AND p.user_id=(SELECT auth.uid())
  )
$$;
REVOKE ALL ON FUNCTION public.my_career_xp(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_career_xp(uuid) TO authenticated;
