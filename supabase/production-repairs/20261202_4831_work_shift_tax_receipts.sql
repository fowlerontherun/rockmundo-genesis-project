-- #4831: include new work-shift settlements in the existing personal income tax receipts.
-- This is a receipt-only bridge: settle_work_shift_atomic remains the sole cash/treasury writer.
-- No backfill, balance adjustment or second tax charge.
BEGIN;
ALTER TABLE public.player_income_tax_receipts DROP CONSTRAINT player_income_tax_receipts_source_kind_check;
ALTER TABLE public.player_income_tax_receipts ADD CONSTRAINT player_income_tax_receipts_source_kind_check
 CHECK (source_kind IN ('band_weekly_pay','mayor_salary','company_wage','company_dividend','work_shift'));
CREATE OR REPLACE FUNCTION public.record_work_shift_income_tax_receipt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $fn$
DECLARE v_city uuid; v_rate numeric; v_period text; v_id uuid;
BEGIN
 IF NEW.gross_earnings <= 0 THEN RETURN NEW; END IF;
 SELECT j.city_id INTO v_city FROM public.shift_history s JOIN public.jobs j ON j.id=s.job_id WHERE s.id=NEW.shift_id;
 IF v_city IS NULL THEN RETURN NEW; END IF;
 -- The settlement has the actual tax and net cash. Do not recalculate the amount.
 SELECT greatest(0,least(50,coalesce(l.income_tax_rate,0))) INTO v_rate
 FROM public.city_laws l WHERE l.city_id=v_city AND l.effective_until IS NULL
 ORDER BY l.effective_from DESC NULLS LAST LIMIT 1;
 v_period:=to_char(timezone('utc',NEW.created_at),'YYYY-MM');
 INSERT INTO public.player_income_tax_receipts(profile_id,source_kind,source_key,city_id,tax_period,gross_minor,tax_minor,net_minor,base_tax_rate,created_at)
 VALUES(NEW.profile_id,'work_shift','work-shift:'||NEW.shift_id,v_city,v_period,
 NEW.gross_earnings::bigint*100,NEW.city_tax::bigint*100,NEW.net_earnings::bigint*100,coalesce(v_rate,0),NEW.created_at)
 ON CONFLICT(source_key) DO NOTHING RETURNING id INTO v_id;
 IF v_id IS NULL THEN RETURN NEW; END IF;
 INSERT INTO public.tax_period_summaries(owner_type,owner_id,tax_jurisdiction,tax_period,taxable_income_minor,tax_withheld_minor,tax_paid_minor)
 VALUES('player',NEW.profile_id,'city:'||v_city,v_period,NEW.gross_earnings::bigint*100,NEW.city_tax::bigint*100,NEW.city_tax::bigint*100)
 ON CONFLICT(owner_type,owner_id,tax_period) DO UPDATE SET
 taxable_income_minor=public.tax_period_summaries.taxable_income_minor+EXCLUDED.taxable_income_minor,
 tax_withheld_minor=public.tax_period_summaries.tax_withheld_minor+EXCLUDED.tax_withheld_minor,
 tax_paid_minor=public.tax_period_summaries.tax_paid_minor+EXCLUDED.tax_paid_minor,
 tax_jurisdiction=CASE WHEN public.tax_period_summaries.tax_jurisdiction=EXCLUDED.tax_jurisdiction THEN EXCLUDED.tax_jurisdiction ELSE 'multiple cities' END,
 last_calculated_at=now(),updated_at=now();
 RETURN NEW;
END; $fn$;
REVOKE ALL ON FUNCTION public.record_work_shift_income_tax_receipt() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS record_work_shift_income_tax_receipt ON public.work_shift_settlements;
CREATE TRIGGER record_work_shift_income_tax_receipt AFTER INSERT ON public.work_shift_settlements
 FOR EACH ROW EXECUTE FUNCTION public.record_work_shift_income_tax_receipt();
COMMIT;
