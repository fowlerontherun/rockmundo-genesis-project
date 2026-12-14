CREATE TABLE public.gig_band_health_receipts (
 gig_id uuid PRIMARY KEY REFERENCES public.gigs(id),
 band_id uuid NOT NULL REFERENCES public.bands(id),
 before_balances jsonb NOT NULL,
 after_balances jsonb NOT NULL,
 awarded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gig_band_health_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_band_health_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.gig_band_health_receipts TO service_role;
CREATE OR REPLACE FUNCTION public.settle_gig_band_health(p_gig_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE g public.gigs%ROWTYPE; o public.gig_outcomes%ROWTYPE; b public.bands%ROWTYPE; a public.bands%ROWTYPE; d jsonb; m integer; r integer; s integer; ch integer; prior jsonb; subsequent jsonb;
BEGIN
 SELECT * INTO g FROM public.gigs WHERE id=p_gig_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF EXISTS(SELECT 1 FROM public.gig_band_health_receipts WHERE gig_id=g.id) THEN RETURN jsonb_build_object('status','already_applied'); END IF;
 SELECT * INTO o FROM public.gig_outcomes WHERE gig_id=g.id;
 IF NOT FOUND OR o.completed_at IS NULL OR o.production_breakdown->>'health_reward_version' IS DISTINCT FROM 'atomic_v1' THEN RETURN jsonb_build_object('status','legacy_or_not_ready'); END IF;
 IF g.status NOT IN ('in_progress','completed') OR NOT EXISTS(SELECT 1 FROM public.gig_band_reward_receipts WHERE gig_id=g.id) THEN RAISE EXCEPTION 'health_reward_not_eligible'; END IF;
 d:=o.production_breakdown->'health_reward_deltas';
 m:=(d->>'morale')::integer; r:=(d->>'reputation')::integer; s:=(d->>'sentiment')::integer; ch:=o.chemistry_change;
 IF m IS NULL OR r IS NULL OR s IS NULL OR ch IS NULL OR m NOT BETWEEN -15 AND 13 OR r NOT BETWEEN -9 AND 8 OR s NOT BETWEEN -15 AND 10 OR ch NOT BETWEEN -2 AND 3 THEN RAISE EXCEPTION 'invalid_health_reward_deltas'; END IF;
 SELECT * INTO STRICT b FROM public.bands WHERE id=g.band_id FOR UPDATE;
 UPDATE public.bands SET chemistry_level=greatest(0,least(100,coalesce(chemistry_level,50)+ch)),morale=greatest(0,least(100,coalesce(morale,50)+m)),reputation_score=greatest(-100,least(100,coalesce(reputation_score,0)+r)),fan_sentiment_score=greatest(-100,least(100,coalesce(fan_sentiment_score,0)+s)) WHERE id=g.band_id RETURNING * INTO STRICT a;
 prior:=jsonb_build_object('chemistry',b.chemistry_level,'morale',b.morale,'reputation',b.reputation_score,'sentiment',b.fan_sentiment_score);
 subsequent:=jsonb_build_object('chemistry',a.chemistry_level,'morale',a.morale,'reputation',a.reputation_score,'sentiment',a.fan_sentiment_score);
 INSERT INTO public.band_health_events(band_id,event_type,delta,new_value,source,description)
 SELECT g.band_id,v.kind,round(v.after_value-v.before_value)::integer,round(v.after_value)::integer,'gig_completion','Gig '||g.id::text
 FROM (VALUES ('morale',coalesce(b.morale,50),a.morale),('reputation',coalesce(b.reputation_score,0),a.reputation_score),('sentiment',coalesce(b.fan_sentiment_score,0),a.fan_sentiment_score)) v(kind,before_value,after_value)
 WHERE round(v.after_value-v.before_value)<>0;
 INSERT INTO public.gig_band_health_receipts(gig_id,band_id,before_balances,after_balances) VALUES(g.id,g.band_id,prior,subsequent);
 RETURN jsonb_build_object('status','applied','before',prior,'after',subsequent);
END $$;
REVOKE ALL ON FUNCTION public.settle_gig_band_health(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_gig_band_health(uuid) TO service_role;
