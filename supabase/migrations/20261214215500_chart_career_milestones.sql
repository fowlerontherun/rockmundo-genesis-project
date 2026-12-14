ALTER TABLE public.career_xp_events DROP CONSTRAINT career_xp_events_source_type_check;
ALTER TABLE public.career_xp_events ADD CONSTRAINT career_xp_events_source_type_check CHECK (source_type IN ('band_rehearsal','recording_session','songwriting_session','song_completed','gig_performance','first_gig','tour_completed','university_attendance','university_completed','mentor_session','book_reading','dj_performance','award_win','release_published','chart_entry','chart_top10','chart_number1'));

-- Explicit settlement after operator review, never triggered by provisional
-- chart publication. A track earns each milestone once across all markets.
CREATE OR REPLACE FUNCTION public.settle_reviewed_chart_career_xp(p_chart_date date)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_count integer;
BEGIN
 IF coalesce(auth.jwt()->>'role','') <> 'service_role' THEN
   RAISE EXCEPTION 'SERVICE_ROLE_REQUIRED' USING ERRCODE='42501';
 END IF;
 IF p_chart_date IS NULL OR p_chart_date >= (now() AT TIME ZONE 'UTC')::date THEN
   RAISE EXCEPTION 'Chart edition must be from a previous UTC day';
 END IF;
 -- Match the lock in replace_chart_entries_atomic.
 PERFORM pg_advisory_xact_lock(hashtext('rockmundo:chart:' || p_chart_date::text));
 INSERT INTO public.career_xp_events(profile_id,source_type,source_id,xp,earned_at)
 SELECT s.profile_id,m.kind,s.id,m.amount,now()
 FROM public.chart_entries c
 JOIN public.songs s ON s.id=c.song_id
 JOIN public.profiles p ON p.id=s.profile_id AND p.user_id=s.user_id
 JOIN auth.users u ON u.id=p.user_id
 CROSS JOIN (VALUES ('chart_entry',500,100),('chart_top10',1000,10),('chart_number1',2500,1)) m(kind,amount,max_rank)
 WHERE c.chart_date=p_chart_date AND c.release_id IS NULL
 AND c.rank BETWEEN 1 AND m.max_rank
 AND s.band_id IS NULL AND p.deleted_at IS NULL AND u.deleted_at IS NULL
 AND NOT coalesce(u.is_anonymous,false)
 AND EXISTS (
 SELECT 1 FROM public.release_songs rs JOIN public.releases r ON r.id=rs.release_id
 WHERE rs.song_id=s.id AND r.release_status='released' AND r.band_id IS NULL
 AND r.user_id=p.user_id AND r.release_date <= (p_chart_date+1)::timestamp AT TIME ZONE 'UTC'
 )
 GROUP BY s.profile_id,m.kind,s.id,m.amount
 ON CONFLICT (profile_id,source_type,source_id) DO NOTHING;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.settle_reviewed_chart_career_xp(date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_reviewed_chart_career_xp(date) TO service_role;
