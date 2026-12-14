CREATE TABLE IF NOT EXISTS public.gig_band_reward_receipts (
 gig_id uuid PRIMARY KEY REFERENCES public.gigs(id),
 band_id uuid NOT NULL REFERENCES public.bands(id),
 before_balances jsonb NOT NULL,
 after_balances jsonb NOT NULL,
 awarded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gig_band_reward_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_band_reward_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.gig_band_reward_receipts TO service_role;
CREATE OR REPLACE FUNCTION public.settle_gig_band_rewards(p_gig_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE g public.gigs%ROWTYPE; o public.gig_outcomes%ROWTYPE; b public.bands%ROWTYPE; a public.bands%ROWTYPE; prior jsonb; subsequent jsonb;
BEGIN
 SELECT * INTO g FROM public.gigs WHERE id=p_gig_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF EXISTS (SELECT 1 FROM public.gig_band_reward_receipts WHERE gig_id=g.id) THEN RETURN jsonb_build_object('status','already_applied'); END IF;
 SELECT * INTO o FROM public.gig_outcomes WHERE gig_id=g.id;
 IF NOT FOUND OR o.completed_at IS NULL OR o.production_breakdown->>'band_reward_version' IS DISTINCT FROM 'atomic_v1' THEN RETURN jsonb_build_object('status','legacy_or_not_ready'); END IF;
 IF g.status NOT IN ('in_progress','completed') OR NOT EXISTS(SELECT 1 FROM public.gig_financial_settlements WHERE gig_id=g.id) THEN RAISE EXCEPTION 'gig_reward_not_eligible'; END IF;
 IF o.fame_gained IS NULL OR o.new_followers IS NULL OR o.casual_fans_gained IS NULL OR o.dedicated_fans_gained IS NULL OR o.superfans_gained IS NULL OR least(o.fame_gained,o.new_followers,o.casual_fans_gained,o.dedicated_fans_gained,o.superfans_gained)<0 THEN RAISE EXCEPTION 'invalid_gig_reward'; END IF;
 SELECT * INTO STRICT b FROM public.bands WHERE id=g.band_id FOR UPDATE;
 UPDATE public.bands SET
 fame=least(2147483647, greatest(0,coalesce(fame,0)::bigint+o.fame_gained)),
 total_fans=least(2147483647,greatest(0,coalesce(total_fans,0)::bigint+o.new_followers)),
 casual_fans=least(2147483647,greatest(0,coalesce(casual_fans,0)::bigint+o.casual_fans_gained)),
 dedicated_fans=least(2147483647,greatest(0,coalesce(dedicated_fans,0)::bigint+o.dedicated_fans_gained)),
 superfans=least(2147483647,greatest(0,coalesce(superfans,0)::bigint+o.superfans_gained)),
 performance_count=least(2147483647,greatest(0,coalesce(performance_count,0)::bigint+1))
 WHERE id=g.band_id RETURNING * INTO STRICT a;
 prior=jsonb_build_object('fame',b.fame,'total_fans',b.total_fans,'casual_fans',b.casual_fans,'dedicated_fans',b.dedicated_fans,'superfans',b.superfans,'performance_count',b.performance_count);
 subsequent=jsonb_build_object('fame',a.fame,'total_fans',a.total_fans,'casual_fans',a.casual_fans,'dedicated_fans',a.dedicated_fans,'superfans',a.superfans,'performance_count',a.performance_count);
 INSERT INTO public.gig_band_reward_receipts(gig_id,band_id,before_balances,after_balances) VALUES(g.id,g.band_id,prior,subsequent);
 RETURN jsonb_build_object('status','applied','before',prior,'after',subsequent);
END $$;
REVOKE ALL ON FUNCTION public.settle_gig_band_rewards(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_gig_band_rewards(uuid) TO service_role;
