CREATE OR REPLACE FUNCTION public.reconcile_atomic_gig_rewards() RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE g record; v jsonb; n integer:=0; repaired integer:=0; failed integer:=0; errors jsonb:='[]'; summary jsonb;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('reconcile_atomic_gig_rewards',0)) THEN RETURN jsonb_build_object('status','busy'); END IF;
 FOR g IN
 SELECT x.id,x.band_id,o.production_breakdown AS markers,o.actual_attendance,o.new_followers,o.superfans_gained,o.casual_fans_gained,o.dedicated_fans_gained,o.performance_grade
 FROM public.gigs x JOIN public.gig_outcomes o ON o.gig_id=x.id
 WHERE x.status='completed' AND x.result_ready_at<now()-interval '20 minutes' AND o.completed_at IS NOT NULL
 AND o.production_breakdown->>'band_reward_version'='atomic_v1'
 AND (NOT EXISTS(SELECT 1 FROM public.gig_financial_settlements r WHERE r.gig_id=x.id)
 OR NOT EXISTS(SELECT 1 FROM public.gig_band_reward_receipts r WHERE r.gig_id=x.id)
 OR (o.production_breakdown->>'health_reward_version'='atomic_v1' AND NOT EXISTS(SELECT 1 FROM public.gig_band_health_receipts r WHERE r.gig_id=x.id))
 OR (o.production_breakdown->>'regional_reward_version'='atomic_v1' AND EXISTS(SELECT 1 FROM public.venues v JOIN public.cities c ON c.id=v.city_id WHERE v.id=x.venue_id AND nullif(trim(c.country),'') IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM public.gig_regional_reward_receipts r WHERE r.gig_id=x.id))
 OR (o.production_breakdown->>'personal_reward_version'='atomic_v1' AND EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o.production_breakdown->'personal_reward_recipients')='array' THEN o.production_breakdown->'personal_reward_recipients' ELSE '[]'::jsonb END) m WHERE NOT EXISTS(SELECT 1 FROM public.gig_personal_reward_receipts r WHERE r.gig_id=x.id AND r.profile_id::text=m->>'profile_id')))
 OR NOT EXISTS(SELECT 1 FROM public.gig_fan_conversions r WHERE r.gig_id=x.id))
 ORDER BY x.result_ready_at,x.id LIMIT 10 FOR UPDATE OF x SKIP LOCKED
 LOOP
 n:=n+1;
 BEGIN
 IF g.markers->>'finance_version'='arena_stadium_v2' THEN PERFORM public.settle_gig_finance_v2(g.id); END IF;
 v:=public.settle_gig_band_rewards(g.id);
 IF v->>'status' NOT IN ('applied','already_applied') THEN RAISE EXCEPTION 'band settlement not eligible'; END IF;
 IF g.markers->>'health_reward_version'='atomic_v1' THEN
 v:=public.settle_gig_band_health(g.id); IF v->>'status' NOT IN ('applied','already_applied') THEN RAISE EXCEPTION 'health settlement not eligible'; END IF; END IF;
 IF g.markers->>'regional_reward_version'='atomic_v1' THEN
 v:=public.settle_gig_regional_rewards(g.id); IF v->>'status' NOT IN ('applied','already_applied','no_location') THEN RAISE EXCEPTION 'regional settlement not eligible'; END IF; END IF;
 IF g.markers->>'personal_reward_version'='atomic_v1' THEN
 v:=public.settle_gig_personal_rewards(g.id); IF v->>'status' NOT IN ('applied','already_applied') THEN RAISE EXCEPTION 'personal settlement not eligible'; END IF; END IF;
 IF g.actual_attendance>=0 AND g.new_followers>=0 THEN
 INSERT INTO public.gig_fan_conversions(gig_id,band_id,attendance_count,new_fans_gained,superfans_converted,conversion_rate,fan_demographics)
 VALUES(g.id,g.band_id,g.actual_attendance,g.new_followers,coalesce(g.superfans_gained,0),CASE WHEN g.actual_attendance>0 THEN g.new_followers::numeric/g.actual_attendance ELSE 0 END,jsonb_build_object('casual_fans',g.casual_fans_gained,'dedicated_fans',g.dedicated_fans_gained,'performance_grade',g.performance_grade,'recovery_source','atomic_outcome','conversion_rate_basis','realised_followers_per_attendee'))
 ON CONFLICT(gig_id) DO NOTHING;
 END IF;
 repaired:=repaired+1;
 EXCEPTION WHEN OTHERS THEN failed:=failed+1; errors:=errors||jsonb_build_array(jsonb_build_object('gig_id',g.id,'sqlstate',SQLSTATE,'error',SQLERRM));
 END;
 END LOOP;
 IF repaired>0 THEN PERFORM public.sync_gig_xp_totals(); END IF;
 summary:=jsonb_build_object('checked',n,'reconciled',repaired,'failed',failed,'errors',errors);
 INSERT INTO public.cron_job_runs(job_name,status,completed_at,processed_count,error_count,result_summary) VALUES('reconcile-atomic-gig-rewards',CASE WHEN failed>0 THEN 'error' ELSE 'success' END,now(),n,failed,summary);
 RETURN summary;
END $$;
REVOKE ALL ON FUNCTION public.reconcile_atomic_gig_rewards() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_atomic_gig_rewards() TO service_role;
SELECT cron.schedule('reconcile-atomic-gig-rewards','9,24,39,54 * * * *','SELECT public.reconcile_atomic_gig_rewards()');
