CREATE TABLE public.national_fan_reconciliation_audit AS SELECT f.*,now() AS captured_at FROM public.band_country_fans f;
ALTER TABLE public.national_fan_reconciliation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.national_fan_reconciliation_audit FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.national_fan_reconciliation_audit TO service_role;
WITH city AS (SELECT band_id,country,sum(greatest(0,total_fans))::bigint n FROM public.band_city_fans GROUP BY 1,2),
base AS (SELECT f.id,f.band_id,greatest(0,coalesce(c.n,0)) floor_n,greatest(0,f.total_fans-coalesce(c.n,0)) extra,greatest(0,b.total_fans) budget FROM public.band_country_fans f JOIN public.bands b ON b.id=f.band_id LEFT JOIN city c ON c.band_id=f.band_id AND c.country=f.country),
weights AS (SELECT *,sum(floor_n) OVER(PARTITION BY band_id) floors,sum(extra) OVER(PARTITION BY band_id) extras FROM base),
targets AS (SELECT id,(floor_n+floor(extra*least(1::numeric,greatest(0,budget-floors)::numeric/greatest(1,extras))))::int n FROM weights)
UPDATE public.band_country_fans f SET total_fans=t.n,superfans=least(greatest(0,coalesce(f.superfans,0)),t.n),dedicated_fans=least(greatest(0,coalesce(f.dedicated_fans,0)),t.n-least(greatest(0,coalesce(f.superfans,0)),t.n)),casual_fans=greatest(0,t.n-least(greatest(0,coalesce(f.superfans,0)),t.n)-least(greatest(0,coalesce(f.dedicated_fans,0)),t.n-least(greatest(0,coalesce(f.superfans,0)),t.n))) FROM targets t WHERE f.id=t.id;
CREATE FUNCTION public.limit_national_fan_growth() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE capacity bigint; previous bigint:=0; requested bigint; accepted bigint; others bigint; global_total bigint;
BEGIN
 IF TG_OP='UPDATE' THEN previous:=greatest(0,coalesce(OLD.total_fans,0)); END IF;
 SELECT floor(sum(greatest(0,population))*0.2)::bigint INTO capacity FROM public.cities WHERE country=NEW.country;
 SELECT greatest(0,total_fans) INTO global_total FROM public.bands WHERE id=NEW.band_id FOR UPDATE;
 SELECT coalesce(sum(greatest(0,total_fans)),0) INTO others FROM public.band_country_fans WHERE band_id=NEW.band_id AND id IS DISTINCT FROM NEW.id;
 requested:=greatest(0,coalesce(NEW.total_fans,0));
 IF requested>previous THEN
 accepted:=least(requested-previous,greatest(0,coalesce(capacity,global_total,0)-previous),greatest(0,coalesce(global_total,0)-others-previous));
 IF capacity>0 THEN accepted:=floor(accepted*greatest(0,1-previous::numeric/capacity)); END IF;
 requested:=previous+accepted;
 END IF;
 NEW.total_fans:=requested;
 NEW.superfans:=least(requested,greatest(0,coalesce(NEW.superfans,0)));
 NEW.dedicated_fans:=least(requested-NEW.superfans,greatest(0,coalesce(NEW.dedicated_fans,0)));
 NEW.casual_fans:=requested-NEW.superfans-NEW.dedicated_fans;
 RETURN NEW;
END $$;
CREATE TRIGGER limit_national_fan_growth BEFORE INSERT OR UPDATE OF total_fans,casual_fans,dedicated_fans,superfans ON public.band_country_fans FOR EACH ROW EXECUTE FUNCTION public.limit_national_fan_growth();
REVOKE ALL ON FUNCTION public.limit_national_fan_growth() FROM PUBLIC,anon,authenticated;
