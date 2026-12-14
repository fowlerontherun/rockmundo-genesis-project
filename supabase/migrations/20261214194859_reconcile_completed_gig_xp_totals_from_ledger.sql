CREATE OR REPLACE FUNCTION public.sync_gig_xp_totals() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE n integer;
BEGIN
  WITH totals AS (
    SELECT metadata->>'gig_id' AS gig_id, sum(xp_amount)::integer AS xp
    FROM public.experience_ledger
    WHERE activity_type='gig_performance' AND metadata->>'gig_id' IS NOT NULL
    GROUP BY 1
  )
  UPDATE public.gig_outcomes o SET total_xp_awarded=t.xp
  FROM totals t JOIN public.gigs g ON g.id::text=t.gig_id
  WHERE o.gig_id=g.id AND g.status='completed' AND g.result_ready_at IS NOT NULL
    AND o.total_xp_awarded IS DISTINCT FROM t.xp;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.sync_gig_xp_totals() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_gig_xp_totals() TO service_role;
SELECT public.sync_gig_xp_totals();
SELECT cron.schedule('sync-gig-xp-totals','2,17,32,47 * * * *','SELECT public.sync_gig_xp_totals();');
