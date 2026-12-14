CREATE TABLE IF NOT EXISTS public.gig_personal_reward_receipts (
 gig_id uuid NOT NULL REFERENCES public.gigs(id),
 profile_id uuid NOT NULL REFERENCES public.profiles(id),
 user_id uuid NOT NULL,
 touring boolean NOT NULL,
 xp_amount integer NOT NULL CHECK (xp_amount>=0),
 fame_amount integer NOT NULL CHECK (fame_amount>=0),
 fans_amount integer NOT NULL CHECK (fans_amount>=0),
 before_balances jsonb NOT NULL,
 after_balances jsonb NOT NULL,
 awarded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(gig_id,profile_id)
);
ALTER TABLE public.gig_personal_reward_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_personal_reward_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.gig_personal_reward_receipts TO service_role;
CREATE OR REPLACE FUNCTION public.settle_gig_personal_rewards(p_gig_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE g public.gigs%ROWTYPE; o public.gig_outcomes%ROWTYPE; m jsonb; r public.profiles%ROWTYPE; a public.profiles%ROWTYPE; recipients jsonb; n integer; awarded integer:=0; x integer; f integer; v_fans integer; touring boolean; pid uuid;
BEGIN
 SELECT * INTO g FROM public.gigs WHERE id=p_gig_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 SELECT * INTO o FROM public.gig_outcomes WHERE gig_id=g.id;
 IF NOT FOUND OR o.completed_at IS NULL OR o.production_breakdown->>'personal_reward_version' IS DISTINCT FROM 'atomic_v1' THEN RETURN jsonb_build_object('status','legacy_or_not_ready'); END IF;
 IF g.status NOT IN ('in_progress','completed') OR NOT EXISTS(SELECT 1 FROM public.gig_band_reward_receipts WHERE gig_id=g.id) THEN RAISE EXCEPTION 'personal_reward_not_eligible'; END IF;
 recipients:=o.production_breakdown->'personal_reward_recipients';
 IF jsonb_typeof(recipients) IS DISTINCT FROM 'array' OR o.fame_gained IS NULL OR o.new_followers IS NULL OR least(o.fame_gained,o.new_followers)<0 THEN RAISE EXCEPTION 'invalid_personal_reward_snapshot'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(recipients) v GROUP BY v->>'profile_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate_reward_recipient'; END IF;
 SELECT count(*) INTO n FROM jsonb_array_elements(recipients) v WHERE NOT coalesce((v->>'touring')::boolean,false);
 FOR m IN SELECT value FROM jsonb_array_elements(recipients) ORDER BY value->>'profile_id' LOOP
  pid:=(m->>'profile_id')::uuid;
  touring:=coalesce((m->>'touring')::boolean,false);
  IF EXISTS(SELECT 1 FROM public.gig_personal_reward_receipts WHERE gig_id=g.id AND profile_id=pid) THEN CONTINUE; END IF;
  SELECT * INTO STRICT r FROM public.profiles WHERE id=pid FOR UPDATE;
  IF r.user_id IS DISTINCT FROM (m->>'user_id')::uuid THEN RAISE EXCEPTION 'reward_recipient_account_changed'; END IF;
  x:=CASE WHEN touring THEN 0 ELSE floor(floor(o.fame_gained::numeric*1.5)/greatest(n,1))::integer END;
  f:=round(o.fame_gained::numeric*CASE WHEN touring THEN 0.1 ELSE 0.6 END)::integer;
  v_fans:=CASE WHEN touring THEN 0 ELSE round(o.new_followers::numeric*0.3/greatest(n,1))::integer END;
  IF NOT touring THEN
   INSERT INTO public.experience_ledger(user_id,profile_id,activity_type,xp_amount,metadata)
   VALUES(r.user_id,pid,'gig_performance',x,jsonb_build_object('gig_id',g.id,'band_id',g.band_id,'transaction_ref','gig-xp:'||g.id,'rating',o.overall_rating,'attendance',o.actual_attendance,'personal_fame_gained',f,'personal_fans_gained',v_fans));
  END IF;
  UPDATE public.profiles SET fame=least(2147483647,greatest(0,coalesce(fame,0)::bigint+f)),fans=least(2147483647,greatest(0,coalesce(profiles.fans,0)::bigint+v_fans))
  WHERE id=pid RETURNING * INTO STRICT a;
  INSERT INTO public.gig_personal_reward_receipts(gig_id,profile_id,user_id,touring,xp_amount,fame_amount,fans_amount,before_balances,after_balances)
  VALUES(g.id,pid,r.user_id,touring,x,f,v_fans,jsonb_build_object('fame',r.fame,'fans',r.fans),jsonb_build_object('fame',a.fame,'fans',a.fans));
  awarded:=awarded+1;
 END LOOP;
 RETURN jsonb_build_object('status',CASE WHEN awarded>0 THEN 'applied' ELSE 'already_applied' END,'awarded',awarded);
END $$;
REVOKE ALL ON FUNCTION public.settle_gig_personal_rewards(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_gig_personal_rewards(uuid) TO service_role;
