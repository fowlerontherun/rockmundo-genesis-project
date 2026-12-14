ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS auto_worker_token uuid;
CREATE OR REPLACE FUNCTION public.claim_gig_auto_worker_v2(p_gig_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE t uuid;
BEGIN
 UPDATE public.gigs SET auto_worker_token=gen_random_uuid(),auto_worker_last_at=now(),auto_worker_next_at=now()+interval '5 minutes'
 WHERE id=p_gig_id AND status='in_progress' AND (auto_worker_next_at IS NULL OR auto_worker_next_at<=now()) AND (completion_claimed_at IS NULL OR completion_claimed_at<=now()-interval '5 minutes')
 RETURNING auto_worker_token INTO t;
 RETURN t;
END $$;
CREATE OR REPLACE FUNCTION public.finish_gig_auto_worker_v2(p_gig_id uuid,p_token uuid,p_failed boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE n integer;
BEGIN
 UPDATE public.gigs SET auto_worker_token=NULL,
 auto_worker_failures=CASE WHEN p_failed AND status='in_progress' THEN least(coalesce(auto_worker_failures,0)+1,10) ELSE 0 END,
 auto_worker_next_at=CASE WHEN p_failed AND status='in_progress' THEN now()+make_interval(mins=>least(120,15*power(2,least(coalesce(auto_worker_failures,0),3))::integer)) ELSE NULL END
 WHERE id=p_gig_id AND auto_worker_token=p_token AND p_token IS NOT NULL;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n=1;
END $$;
-- Legacy callers must never release a token-aware lease.
CREATE OR REPLACE FUNCTION public.finish_gig_auto_worker(p_gig_id uuid,p_failed boolean) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 UPDATE public.gigs SET auto_worker_failures=CASE WHEN p_failed AND status='in_progress' THEN least(coalesce(auto_worker_failures,0)+1,10) ELSE 0 END,
 auto_worker_next_at=CASE WHEN p_failed AND status='in_progress' THEN now()+make_interval(mins=>least(120,15*power(2,least(coalesce(auto_worker_failures,0),3))::integer)) ELSE NULL END
 WHERE id=p_gig_id AND auto_worker_token IS NULL;
$$;
REVOKE ALL ON FUNCTION public.claim_gig_auto_worker_v2(uuid),public.finish_gig_auto_worker_v2(uuid,uuid,boolean),public.finish_gig_auto_worker(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_gig_auto_worker_v2(uuid),public.finish_gig_auto_worker_v2(uuid,uuid,boolean),public.finish_gig_auto_worker(uuid,boolean) TO service_role;
