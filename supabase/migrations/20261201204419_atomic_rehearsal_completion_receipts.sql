-- Existing status triggers own familiarity, recovery and learning XP.
-- Settle once in a single transaction, then report actual before/after gains.
CREATE TABLE IF NOT EXISTS private.rehearsal_completion_receipts (
  rehearsal_id uuid PRIMARY KEY REFERENCES public.band_rehearsals(id) ON DELETE CASCADE,
  band_id uuid NOT NULL,
  completed_at timestamptz NOT NULL,
  funding_verified boolean NOT NULL,
  result jsonb NOT NULL
);
ALTER TABLE private.rehearsal_completion_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.rehearsal_completion_receipts FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.finalize_rehearsal_completion(p_rehearsal_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  r public.band_rehearsals;
  b public.bands;
  v_minutes integer;
  v_hours numeric;
  v_chemistry integer;
  v_morale numeric;
  v_xp integer := 0;
  v_funded boolean;
  v_songs uuid[];
  v_before jsonb;
  v_results jsonb;
  v_result jsonb;
  v_xp_count integer;
BEGIN
  IF coalesce(nullif(current_setting('request.jwt.claim.role',true),''), auth.jwt()->>'role', nullif(current_setting('role',true),'none')) IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO r FROM public.band_rehearsals WHERE id=p_rehearsal_id FOR UPDATE;
  IF NOT FOUND OR r.status IS DISTINCT FROM 'in_progress'
     OR r.scheduled_start IS NULL OR r.scheduled_end IS NULL
     OR r.scheduled_end > now()
     OR r.scheduled_end <= r.scheduled_start
     OR r.scheduled_end-r.scheduled_start > interval '8 hours'
     OR EXISTS (SELECT 1 FROM private.rehearsal_completion_receipts q WHERE q.rehearsal_id=r.id)
  THEN RETURN NULL; END IF;

  SELECT * INTO b FROM public.bands WHERE id=r.band_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'rehearsal_band_missing'; END IF;

  v_minutes := floor(extract(epoch FROM r.scheduled_end-r.scheduled_start)/60)::integer;
  v_hours := v_minutes/60.0;
  IF v_minutes < 30 THEN RETURN NULL; END IF;
  SELECT EXISTS (
    SELECT 1 FROM public.booking_payments p
    WHERE p.booking_type='rehearsal' AND p.booking_id=r.id
      AND p.band_id=r.band_id AND p.profile_id=r.payment_profile_id
      AND p.idempotency_key=r.funding_idempotency_key
      AND p.payment_source=r.payment_source
      AND p.amount_minor>0 AND p.amount_minor=r.total_cost::bigint*100
      AND coalesce(p.refunded_amount_minor,0)=0 AND p.refunded_at IS NULL
  ) INTO v_funded;

  -- Preserve the existing worker formula and the learning trigger's 6h cap.
  IF v_funded AND v_minutes BETWEEN 30 AND 360
    AND r.scheduled_start >= r.created_at - interval '5 minutes' THEN
    v_xp := least(90,greatest(5,round(v_hours*15)::integer));
  END IF;
  v_chemistry := least(100,coalesce(b.chemistry_level,0)+
    floor((v_hours*2+1)*round(0.7+greatest(0,least(100,coalesce(b.morale,50)))*0.006,2))::integer)
    - coalesce(b.chemistry_level,0);
  v_chemistry := greatest(0,v_chemistry);
  v_morale := least(100,coalesce(b.morale,50)+least(4,floor(v_hours)+1));

  -- Match the existing status trigger's selected-song precedence.
  SELECT coalesce(array_agg(DISTINCT s.song_id),'{}'::uuid[]) INTO v_songs
  FROM (
    SELECT r.selected_song_id AS song_id WHERE r.selected_song_id IS NOT NULL
    UNION ALL
    SELECT ss.song_id FROM public.setlist_songs ss
      WHERE r.selected_song_id IS NULL AND ss.setlist_id=r.setlist_id AND ss.song_id IS NOT NULL
  ) s;
  PERFORM 1 FROM public.band_song_familiarity f WHERE f.band_id=r.band_id
    AND f.song_id=ANY(v_songs) ORDER BY f.song_id FOR UPDATE;
  SELECT coalesce(jsonb_object_agg(f.song_id::text,coalesce(f.familiarity_minutes,0)),'{}'::jsonb)
    INTO v_before FROM public.band_song_familiarity f
    WHERE f.band_id=r.band_id AND f.song_id=ANY(v_songs);

  -- Status triggers apply familiarity, recovery, learning XP and notices here.
  UPDATE public.band_rehearsals SET status='completed',completed_at=now(),
    xp_earned=v_xp,chemistry_gain=v_chemistry,familiarity_gained=v_minutes
    WHERE id=r.id;
  UPDATE public.bands SET chemistry_level=least(100,coalesce(chemistry_level,0)+v_chemistry),
    morale=v_morale WHERE id=r.band_id;
  -- Reconcile display percentage after recovery effects.
  UPDATE public.band_song_familiarity SET
    familiarity_percentage=least(100,greatest(0,floor(coalesce(familiarity_minutes,0)*100.0/360)::integer))
    WHERE band_id=r.band_id AND song_id=ANY(v_songs);
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'songId',f.song_id,'songTitle',s.title,
    'previousMinutes',coalesce((v_before->>f.song_id::text)::integer,0),
    'newMinutes',coalesce(f.familiarity_minutes,0),
    'addedMinutes',coalesce(f.familiarity_minutes,0)-coalesce((v_before->>f.song_id::text)::integer,0),
    'newStage',f.rehearsal_stage
  ) ORDER BY f.song_id),'[]'::jsonb) INTO v_results
  FROM public.band_song_familiarity f JOIN public.songs s ON s.id=f.song_id
  WHERE f.band_id=r.band_id AND f.song_id=ANY(v_songs);
  SELECT count(*)::integer INTO v_xp_count FROM public.band_rehearsal_learning_rewards
    WHERE rehearsal_id=r.id AND xp_awarded>0;
  v_result := jsonb_build_object('rehearsalId',r.id,'bandId',r.band_id,
    'songResults',v_results,'chemistryGain',v_chemistry,
    'xpEarned',CASE WHEN v_xp_count>0 THEN v_xp ELSE 0 END,
    'durationHours',v_hours,'xpRecipientCount',v_xp_count);
  INSERT INTO private.rehearsal_completion_receipts(rehearsal_id,band_id,completed_at,funding_verified,result)
    VALUES(r.id,r.band_id,now(),v_funded,v_result);
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.finalize_rehearsal_completion(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_rehearsal_completion(uuid) TO service_role;
