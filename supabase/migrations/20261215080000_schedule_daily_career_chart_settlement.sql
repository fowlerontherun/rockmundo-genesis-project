CREATE OR REPLACE FUNCTION private.run_daily_career_chart_settlement()
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d date := (now() AT TIME ZONE 'UTC')::date-1;
DECLARE old_claims text := current_setting('request.jwt.claims',true);
DECLARE solo integer; band integer;
BEGIN
 IF current_user <> 'postgres' THEN RAISE EXCEPTION 'Trusted scheduler required' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.chart_entries WHERE chart_date=d) THEN RETURN jsonb_build_object('date',d,'status','no_chart'); END IF;
 PERFORM set_config('request.jwt.claims','{"role":"service_role"}',true);
 solo:=public.settle_reviewed_chart_career_xp(d);
 band:=public.settle_reviewed_band_chart_career_xp(d);
 PERFORM set_config('request.jwt.claims',coalesce(old_claims,''),true);
 RETURN jsonb_build_object('date',d,'solo_events',solo,'band_events',band);
END $$;
REVOKE ALL ON FUNCTION private.run_daily_career_chart_settlement() FROM PUBLIC,anon,authenticated,service_role;
SELECT cron.schedule('settle-daily-career-chart-xp','0 8 * * *','SELECT private.run_daily_career_chart_settlement();');
