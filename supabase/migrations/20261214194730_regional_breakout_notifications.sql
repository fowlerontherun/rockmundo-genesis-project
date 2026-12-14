CREATE TABLE public.regional_breakout_alerts (
 release_id uuid NOT NULL REFERENCES public.releases(id) ON DELETE CASCADE,
 country text NOT NULL, week_start date NOT NULL, current_units bigint NOT NULL, previous_units bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(release_id,country,week_start)
);
ALTER TABLE public.regional_breakout_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.regional_breakout_alerts FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.regional_breakout_alerts TO service_role;
CREATE FUNCTION public.notify_regional_breakouts()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
DECLARE n integer;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('rockmundo:regional-breakouts'));
 WITH sales AS (
 SELECT f.release_id,s.country,sum(s.quantity_sold) FILTER(WHERE s.sale_date>=current_date-7)::bigint recent,
 sum(s.quantity_sold) FILTER(WHERE s.sale_date<current_date-7)::bigint prior
 FROM public.release_sales s JOIN public.release_formats f ON f.id=s.release_format_id
 WHERE s.sale_date>=current_date-14 AND s.sale_date<current_date AND s.quantity_sold>0
 AND NOT coalesce(s.allocation_is_reconstructed,false) AND f.format_type IN ('digital','cd','vinyl','cassette') GROUP BY 1,2
 ), streams AS (
 SELECT sr.release_id,a->>'listener_region' country,sum((a->>'daily_streams')::bigint) FILTER(WHERE c.run_date>=current_date-7)::bigint recent,
 sum((a->>'daily_streams')::bigint) FILTER(WHERE c.run_date<current_date-7)::bigint prior
 FROM public.streaming_release_day_claims c JOIN public.song_releases sr ON sr.id=c.song_release_id CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(c.region_breakdown) a
 WHERE c.status='completed' AND c.run_date>=current_date-14 AND c.run_date<current_date AND sr.release_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.release_songs rs WHERE rs.release_id=sr.release_id AND rs.song_id=sr.song_id) GROUP BY 1,2
 ), totals AS (
 SELECT r.id release_id,k.country,coalesce(s.recent,0)+coalesce(t.recent,0)/k.streams_per_unit recent,
 coalesce(s.prior,0)+coalesce(t.prior,0)/k.streams_per_unit prior,k.threshold
 FROM public.releases r JOIN public.national_record_certification_rules k ON k.release_type=r.release_type AND k.tier='silver'
 LEFT JOIN sales s ON s.release_id=r.id AND s.country=k.country LEFT JOIN streams t ON t.release_id=r.id AND t.country=k.country
 WHERE r.release_status='released'
 ), candidates AS (
 SELECT *,row_number() OVER(PARTITION BY release_id ORDER BY recent-prior DESC,country) pos FROM totals
 WHERE prior>=100 AND recent>=greatest(500,threshold/20) AND recent>=prior*1.5 AND recent-prior>=500
 AND NOT EXISTS (SELECT 1 FROM public.regional_breakout_alerts a WHERE a.release_id=totals.release_id AND a.country=totals.country AND a.week_start>=current_date-14)
 ), new_alerts AS (
 INSERT INTO public.regional_breakout_alerts(release_id,country,week_start,current_units,previous_units)
 SELECT release_id,country,date_trunc('week',current_date)::date,recent,prior FROM candidates WHERE pos<=3
 ON CONFLICT DO NOTHING RETURNING *
 ), summaries AS (
 SELECT release_id,string_agg(country||' (+'||round(100.0*(current_units-previous_units)/previous_units)||'%)',', ' ORDER BY current_units-previous_units DESC,country) markets FROM new_alerts GROUP BY 1
 ), recipients AS (
 SELECT DISTINCT s.release_id,p.id profile_id,p.user_id FROM summaries s JOIN public.releases r ON r.id=s.release_id JOIN public.band_members bm ON bm.band_id=r.band_id JOIN public.profiles p ON p.id=bm.profile_id WHERE coalesce(bm.member_status,'active')='active' AND NOT coalesce(bm.is_touring_member,false) AND p.user_id IS NOT NULL
 UNION SELECT s.release_id,p.id,p.user_id FROM summaries s JOIN public.releases r ON r.id=s.release_id JOIN public.profiles p ON p.user_id=r.user_id AND p.is_active=true WHERE r.band_id IS NULL
 )
 INSERT INTO public.notifications(user_id,profile_id,category,type,title,message,action_path,metadata)
 SELECT rec.user_id,rec.profile_id,'career','info','Regional music breakout',r.title||' is gaining momentum in '||s.markets||'. Compare the last seven complete days with the previous week; consider local promotion or touring.','/release/'||r.id,jsonb_build_object('source','regional_breakout','release_id',r.id)
 FROM recipients rec JOIN summaries s ON s.release_id=rec.release_id JOIN public.releases r ON r.id=rec.release_id;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.notify_regional_breakouts() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.notify_regional_breakouts() TO service_role;
SELECT cron.schedule('notify-regional-breakouts','5 7 * * 1','SELECT public.notify_regional_breakouts();');
