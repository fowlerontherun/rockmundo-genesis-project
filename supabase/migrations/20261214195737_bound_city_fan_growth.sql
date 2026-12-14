CREATE OR REPLACE FUNCTION public.limit_city_fan_growth() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE capacity bigint; previous bigint:=0; requested bigint; accepted bigint;
BEGIN
 IF TG_OP='UPDATE' THEN previous:=greatest(0,coalesce(OLD.total_fans,0)); END IF;
 SELECT floor(greatest(0,population)*0.2)::bigint INTO capacity FROM public.cities WHERE id=NEW.city_id;
 requested:=greatest(0,coalesce(NEW.total_fans,0));
 IF requested>previous AND capacity IS NOT NULL THEN
 accepted:=least(requested-previous,greatest(0,capacity-previous));
 IF capacity>0 THEN accepted:=floor(accepted*greatest(0,1-previous::numeric/capacity)); END IF;
 requested:=previous+accepted;
 END IF;
 NEW.total_fans:=requested;
 NEW.superfans:=least(requested,greatest(0,coalesce(NEW.superfans,0)));
 NEW.dedicated_fans:=least(requested-NEW.superfans,greatest(0,coalesce(NEW.dedicated_fans,0)));
 NEW.casual_fans:=requested-NEW.superfans-NEW.dedicated_fans;
 RETURN NEW;
END $$;
CREATE TRIGGER limit_city_fan_growth BEFORE INSERT OR UPDATE OF total_fans,casual_fans,dedicated_fans,superfans ON public.band_city_fans FOR EACH ROW EXECUTE FUNCTION public.limit_city_fan_growth();
REVOKE ALL ON FUNCTION public.limit_city_fan_growth() FROM PUBLIC,anon,authenticated;
