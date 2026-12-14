CREATE TABLE IF NOT EXISTS public.gig_regional_reward_receipts (
 gig_id uuid PRIMARY KEY REFERENCES public.gigs(id),
 band_id uuid NOT NULL REFERENCES public.bands(id),
 city_id uuid,
 country text,
 fame_amount integer NOT NULL,
 fans_amount integer NOT NULL,
 demographic_fans integer NOT NULL DEFAULT 0,
 awarded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gig_regional_reward_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_regional_reward_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.gig_regional_reward_receipts TO service_role;
CREATE OR REPLACE FUNCTION public.settle_gig_regional_rewards(p_gig_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog,public AS $$
DECLARE g public.gigs%ROWTYPE; o public.gig_outcomes%ROWTYPE; c public.cities%ROWTYPE; d record; genre text; n integer; v_fans integer; demo_total integer:=0; global_fame integer;
BEGIN
 SELECT * INTO g FROM public.gigs WHERE id=p_gig_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF EXISTS(SELECT 1 FROM public.gig_regional_reward_receipts WHERE gig_id=g.id) THEN RETURN jsonb_build_object('status','already_applied'); END IF;
 SELECT * INTO o FROM public.gig_outcomes WHERE gig_id=g.id;
 IF NOT FOUND OR o.completed_at IS NULL OR o.production_breakdown->>'regional_reward_version' IS DISTINCT FROM 'atomic_v1' THEN RETURN jsonb_build_object('status','legacy_or_not_ready'); END IF;
 IF g.status NOT IN ('in_progress','completed') OR NOT EXISTS(SELECT 1 FROM public.gig_band_reward_receipts WHERE gig_id=g.id) THEN RAISE EXCEPTION 'regional_reward_not_eligible'; END IF;
 IF o.fame_gained IS NULL OR o.new_followers IS NULL OR o.casual_fans_gained IS NULL OR o.dedicated_fans_gained IS NULL OR o.superfans_gained IS NULL OR least(o.fame_gained,o.new_followers,o.casual_fans_gained,o.dedicated_fans_gained,o.superfans_gained)<0 THEN RAISE EXCEPTION 'invalid_regional_reward'; END IF;
 SELECT coalesce(b.genre,'rock'),b.fame INTO STRICT genre,global_fame FROM public.bands b WHERE b.id=g.band_id FOR UPDATE;
 SELECT ci.* INTO c FROM public.venues v JOIN public.cities ci ON ci.id=v.city_id WHERE v.id=g.venue_id;
 IF NOT FOUND OR c.country IS NULL OR trim(c.country)='' THEN RETURN jsonb_build_object('status','no_location'); END IF;
 INSERT INTO public.band_country_fans AS t(band_id,country,fame,total_fans,casual_fans,dedicated_fans,superfans,has_performed,last_activity_date,updated_at)
 VALUES(g.band_id,c.country,o.fame_gained,o.new_followers,o.casual_fans_gained,o.dedicated_fans_gained,o.superfans_gained,true,now(),now())
 ON CONFLICT(band_id,country) DO UPDATE SET fame=least(2147483647,coalesce(t.fame,0)::bigint+excluded.fame),total_fans=least(2147483647,coalesce(t.total_fans,0)::bigint+excluded.total_fans),casual_fans=least(2147483647,coalesce(t.casual_fans,0)::bigint+excluded.casual_fans),dedicated_fans=least(2147483647,coalesce(t.dedicated_fans,0)::bigint+excluded.dedicated_fans),superfans=least(2147483647,coalesce(t.superfans,0)::bigint+excluded.superfans),has_performed=true,last_activity_date=now(),updated_at=now();
 INSERT INTO public.band_city_fans AS t(band_id,city_id,city_name,country,city_fame,total_fans,casual_fans,dedicated_fans,superfans,gigs_in_city,last_gig_date,updated_at)
 VALUES(g.band_id,c.id,c.name,c.country,o.fame_gained,o.new_followers,o.casual_fans_gained,o.dedicated_fans_gained,o.superfans_gained,1,o.completed_at,now())
 ON CONFLICT(band_id,city_id) DO UPDATE SET city_fame=least(2147483647,coalesce(t.city_fame,0)::bigint+excluded.city_fame),total_fans=least(2147483647,coalesce(t.total_fans,0)::bigint+excluded.total_fans),casual_fans=least(2147483647,coalesce(t.casual_fans,0)::bigint+excluded.casual_fans),dedicated_fans=least(2147483647,coalesce(t.dedicated_fans,0)::bigint+excluded.dedicated_fans),superfans=least(2147483647,coalesce(t.superfans,0)::bigint+excluded.superfans),gigs_in_city=least(2147483647,coalesce(t.gigs_in_city,0)::bigint+1),last_gig_date=greatest(t.last_gig_date,excluded.last_gig_date),updated_at=now();
 INSERT INTO public.band_fame_history(band_id,city_id,country,scope,event_type,fame_value,fame_change) VALUES(g.band_id,c.id,c.country,'city','gig',global_fame,o.fame_gained);
 SELECT count(*) INTO n FROM public.age_demographics;
 FOR d IN SELECT id,genre_preferences FROM public.age_demographics ORDER BY id LOOP
 v_fans:=floor(o.new_followers::numeric*greatest(0,least(1,coalesce(nullif((d.genre_preferences->>genre)::numeric,0),0.5)))/greatest(n,1))::integer;
 IF v_fans>0 THEN
 INSERT INTO public.band_demographic_fans AS t(band_id,demographic_id,city_id,country,fan_count) VALUES(g.band_id,d.id,c.id,c.country,v_fans)
 ON CONFLICT(band_id,demographic_id,city_id) DO UPDATE SET fan_count=least(2147483647,coalesce(t.fan_count,0)::bigint+excluded.fan_count),updated_at=now();
 demo_total:=demo_total+v_fans;
 END IF;
 END LOOP;
 INSERT INTO public.gig_regional_reward_receipts(gig_id,band_id,city_id,country,fame_amount,fans_amount,demographic_fans) VALUES(g.id,g.band_id,c.id,c.country,o.fame_gained,o.new_followers,demo_total);
 RETURN jsonb_build_object('status','applied','demographic_fans',demo_total);
END $$;
REVOKE ALL ON FUNCTION public.settle_gig_regional_rewards(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.settle_gig_regional_rewards(uuid) TO service_role;
