DO $patch$
DECLARE f regprocedure; d text; revised text;
BEGIN
 FOR f IN SELECT unnest(ARRAY['public.settle_reviewed_chart_career_xp(date)'::regprocedure,'public.settle_reviewed_band_chart_career_xp(date)'::regprocedure]) LOOP
  d:=pg_get_functiondef(f);
  revised:=replace(replace(d,'r.release_date <= (p_chart_date+1)::timestamp AT TIME ZONE ''UTC''','r.scheduled_release_date <= p_chart_date AND EXISTS (SELECT 1 FROM public.daily_release_sales_claims sc WHERE sc.release_id=r.id AND sc.status=''completed'' AND sc.sale_date<=p_chart_date)'),'r.release_date < ((p_chart_date+1)::timestamp AT TIME ZONE ''UTC'')','r.scheduled_release_date <= p_chart_date AND EXISTS (SELECT 1 FROM public.daily_release_sales_claims sc WHERE sc.release_id=r.id AND sc.status=''completed'' AND sc.sale_date<=p_chart_date)');
  IF revised=d OR revised LIKE '%r.release_date%' THEN RAISE EXCEPTION 'Unexpected chart function definition: %',f; END IF;
  EXECUTE revised;
 END LOOP;
 f:='private.capture_band_release_career_xp()'::regprocedure;
 d:=pg_get_functiondef(f);
 revised:=replace(d,'q.completed_at<=v_release.release_date','q.completed_at < ((v_release.scheduled_release_date+1)::timestamp AT TIME ZONE ''UTC'') AND q.completed_at<=NEW.finished_at');
 IF revised=d OR revised LIKE '%v_release.release_date%' THEN RAISE EXCEPTION 'Unexpected band release function definition'; END IF;
 EXECUTE revised;
END $patch$;
