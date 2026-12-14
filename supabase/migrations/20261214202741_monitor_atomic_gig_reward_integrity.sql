CREATE OR REPLACE FUNCTION public.monitor_gig_reward_integrity() RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE summary jsonb; total integer;
BEGIN
 WITH candidates AS (
 SELECT g.id,g.band_id,g.status,g.venue_id,o.production_breakdown AS markers
 FROM public.gigs g JOIN public.gig_outcomes o ON o.gig_id=g.id
 WHERE g.status IN ('completed','in_progress') AND o.completed_at IS NOT NULL
 AND coalesce(g.result_ready_at,o.completed_at)<now()-interval '15 minutes'
 AND o.production_breakdown->>'band_reward_version'='atomic_v1'
 ), issues AS (
 SELECT c.id,issue.kind FROM candidates c
 CROSS JOIN LATERAL (VALUES
 ('finance',NOT EXISTS(SELECT 1 FROM public.gig_financial_settlements f WHERE f.gig_id=c.id)),
 ('band',NOT EXISTS(SELECT 1 FROM public.gig_band_reward_receipts r WHERE r.gig_id=c.id)),
 ('health',c.markers->>'health_reward_version'='atomic_v1' AND NOT EXISTS(SELECT 1 FROM public.gig_band_health_receipts r WHERE r.gig_id=c.id)),
 ('regional',c.markers->>'regional_reward_version'='atomic_v1' AND NOT EXISTS(SELECT 1 FROM public.gig_regional_reward_receipts r WHERE r.gig_id=c.id)),
 ('personal_snapshot',c.markers->>'personal_reward_version'='atomic_v1' AND jsonb_typeof(c.markers->'personal_reward_recipients') IS DISTINCT FROM 'array'),
 ('personal',c.markers->>'personal_reward_version'='atomic_v1' AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.markers->'personal_reward_recipients')='array' THEN c.markers->'personal_reward_recipients' ELSE '[]'::jsonb END) m WHERE NOT EXISTS(SELECT 1 FROM public.gig_personal_reward_receipts r WHERE r.gig_id=c.id AND r.profile_id::text=m->>'profile_id'))),
 ('fan_conversion',NOT EXISTS(SELECT 1 FROM public.gig_fan_conversions r WHERE r.gig_id=c.id))
 ) issue(kind,missing) WHERE issue.missing
 ), counts AS (SELECT kind,count(*) AS n FROM issues GROUP BY kind)
 SELECT jsonb_build_object('checked',(SELECT count(*) FROM candidates),'affected_gigs',(SELECT count(DISTINCT id) FROM issues),'missing_receipts',coalesce((SELECT jsonb_object_agg(kind,n) FROM counts),'{}'::jsonb),'sample_gigs',coalesce((SELECT jsonb_agg(id) FROM (SELECT DISTINCT id FROM issues ORDER BY id LIMIT 20) s),'[]'::jsonb)) INTO summary;
 total:=(summary->>'affected_gigs')::integer;
 INSERT INTO public.cron_job_runs(job_name,status,completed_at,processed_count,error_count,result_summary) VALUES('monitor-gig-reward-integrity',CASE WHEN total>0 THEN 'error' ELSE 'success' END,now(),(summary->>'checked')::integer,total,summary);
 RETURN summary;
END $$;
REVOKE ALL ON FUNCTION public.monitor_gig_reward_integrity() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.monitor_gig_reward_integrity() TO service_role;
SELECT cron.schedule('monitor-gig-reward-integrity','4,19,34,49 * * * *','SELECT public.monitor_gig_reward_integrity()');
