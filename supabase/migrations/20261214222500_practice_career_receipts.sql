ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed','mentor_session','book_reading','dj_performance','award_win','release_published','chart_entry','chart_top10','chart_number1','cert_silver','cert_gold','cert_platinum','cert_2x_platinum','cert_5x_platinum','cert_diamond','jam_session','instrument_practice'));
CREATE TABLE private.career_practice_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 instrument_slug text NOT NULL,
 song_id uuid,
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 result jsonb
);
ALTER TABLE private.career_practice_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.career_practice_receipts FROM PUBLIC,anon,authenticated;
CREATE INDEX career_practice_receipts_profile_start ON private.career_practice_receipts(profile_id,started_at DESC);

CREATE FUNCTION public.begin_career_practice(p_profile_id uuid,p_instrument_slug text,p_song_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 PERFORM 1 FROM public.profiles WHERE id=p_profile_id AND user_id=auth.uid() AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice character not owned'; END IF;
 IF p_instrument_slug IS NULL OR p_instrument_slug NOT IN ('guitar','bass','drums','vocals','basic_keyboard','basic_strings','basic_percussions','basic_electronic_instruments')
 OR NOT coalesce(public.skill_tier_unlocked(p_profile_id,p_instrument_slug),false) THEN RAISE EXCEPTION 'Practice instrument unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM private.career_practice_receipts WHERE profile_id=p_profile_id AND started_at>clock_timestamp()-interval '30 seconds') THEN RAISE EXCEPTION 'Practice session recently started'; END IF;
 INSERT INTO private.career_practice_receipts(profile_id,user_id,instrument_slug,song_id)
 VALUES(p_profile_id,auth.uid(),p_instrument_slug,p_song_id) RETURNING id INTO v_id;
 RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.begin_career_practice(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.begin_career_practice(uuid,text,uuid) TO authenticated;

CREATE FUNCTION public.finish_career_practice(p_receipt_id uuid,p_song_title text,p_level_reached integer,p_score integer,p_longest_combo integer,p_notes_hit integer,p_notes_missed integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r private.career_practice_receipts%ROWTYPE; v_result jsonb; v_xp integer;
BEGIN
 SELECT * INTO r FROM private.career_practice_receipts WHERE id=p_receipt_id AND user_id=auth.uid() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice receipt not owned'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=r.profile_id AND user_id=auth.uid() AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice character not owned'; END IF;
 IF r.result IS NOT NULL THEN RETURN r.result; END IF;
 IF clock_timestamp()<r.started_at+interval '30 seconds' OR clock_timestamp()>r.started_at+interval '2 hours' THEN RAISE EXCEPTION 'Practice receipt outside completion window'; END IF;
 IF p_notes_hit IS NULL OR p_notes_missed IS NULL OR p_notes_hit<0 OR p_notes_missed<0 OR p_notes_hit::bigint+p_notes_missed NOT BETWEEN 1 AND 10000 THEN RAISE EXCEPTION 'Invalid practice notes'; END IF;
 v_result:=public.submit_active_practice_session(r.profile_id,r.instrument_slug,r.song_id,p_song_title,p_level_reached,p_score,p_longest_combo,p_notes_hit,p_notes_missed);
 IF v_result->>'awarded' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Practice settlement failed'; END IF;
 -- Client scores are not authoritative. Award a fixed participation amount
 -- independent of the existing daily skill XP cap until gameplay is verified.
 v_xp:=25;
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp)
 VALUES(r.profile_id,'instrument_practice',r.id,v_xp) ON CONFLICT DO NOTHING;
 v_result:=v_result||jsonb_build_object('career_xp_awarded',v_xp);
 UPDATE private.career_practice_receipts SET result=v_result WHERE id=r.id;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.finish_career_practice(uuid,text,integer,integer,integer,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_career_practice(uuid,text,integer,integer,integer,integer,integer) TO authenticated;
