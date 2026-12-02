-- #4831: staged, forward-only production repair. No historical assessment or collection.
-- Restores missing Phase 5 storage without replaying the old, unsafe assessment/payment RPCs.
-- Apply only after staging validation; no automatic national tax charges are enabled.
BEGIN;
DO $$ BEGIN CREATE TYPE public.country_economic_scale AS ENUM ('small','medium','large','major','global'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.country_economic_profile_type AS ENUM ('low_cost_growth_market','mature_high_cost_market','tourism_led_economy','creative_industry_hub','manufacturing_led_economy','service_led_economy','emerging_music_market','highly_regulated_market'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.country_economic_trend AS ENUM ('strong_growth','growth','stable','slowing','decline','severe_decline'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_jurisdiction_status AS ENUM ('draft','active','superseded','archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_entity_type AS ENUM ('player','band','company','venue','festival_organisation','trust','city_government','national_government'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_registration_status AS ENUM ('draft','active','under_review','ended','suspended'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_period_frequency AS ENUM ('per_payroll','weekly','monthly','quarterly','annual','custom'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_period_status AS ENUM ('open','calculating','estimated','ready_to_file','filed','payment_due','partially_paid','paid','refund_due','refunded','overdue','adjusted','under_review','closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_type AS ENUM ('personal_income','band_income','corporation','payroll_withholding','employer_payroll_contribution','sales_tax','vat'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_assessment_status AS ENUM ('estimate','draft','finalised','filed','payment_due','partially_paid','paid','refund_due','refunded','overdue','adjusted','replaced','cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.band_tax_treatment AS ENUM ('pass_through','taxed_entity','hybrid'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_timing_basis AS ENUM ('cash','accrual','withholding_event','sale_event'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.tax_jurisdiction_source AS ENUM ('tax_residence','registration_country','headquarters_country','transaction_location','seller_location','buyer_location','configured_default'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.country_economic_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), country_name text NOT NULL, country_code text NOT NULL UNIQUE, primary_currency_code char(3) NOT NULL DEFAULT 'USD', population_placeholder bigint NOT NULL DEFAULT 1000000,
  economic_size bigint NOT NULL DEFAULT 1000000, economic_scale public.country_economic_scale NOT NULL DEFAULT 'medium', economic_profile public.country_economic_profile_type NOT NULL DEFAULT 'service_led_economy',
  prosperity_index integer NOT NULL DEFAULT 100 CHECK (prosperity_index BETWEEN 1 AND 250), national_cost_index integer NOT NULL DEFAULT 100 CHECK (national_cost_index BETWEEN 1 AND 250), national_wage_index integer NOT NULL DEFAULT 100 CHECK (national_wage_index BETWEEN 1 AND 250), consumer_spending_index integer NOT NULL DEFAULT 100 CHECK (consumer_spending_index BETWEEN 1 AND 250), business_confidence_index integer NOT NULL DEFAULT 100 CHECK (business_confidence_index BETWEEN 1 AND 250), tourism_index integer NOT NULL DEFAULT 100 CHECK (tourism_index BETWEEN 1 AND 250), infrastructure_index integer NOT NULL DEFAULT 100 CHECK (infrastructure_index BETWEEN 1 AND 250), music_industry_index integer NOT NULL DEFAULT 100 CHECK (music_industry_index BETWEEN 1 AND 250), employment_index integer NOT NULL DEFAULT 100 CHECK (employment_index BETWEEN 1 AND 250), inflation_index_placeholder integer NOT NULL DEFAULT 100 CHECK (inflation_index_placeholder BETWEEN 1 AND 250), interest_rate_placeholder_basis_points integer NOT NULL DEFAULT 300 CHECK (interest_rate_placeholder_basis_points BETWEEN 0 AND 10000), tax_burden_index integer NOT NULL DEFAULT 100 CHECK (tax_burden_index BETWEEN 1 AND 250), government_spending_index integer NOT NULL DEFAULT 100 CHECK (government_spending_index BETWEEN 1 AND 250), economic_trend public.country_economic_trend NOT NULL DEFAULT 'stable', default_tax_jurisdiction_id uuid, last_calculated_at timestamptz, configuration_metadata jsonb NOT NULL DEFAULT '{"baseline":100,"balance_note":"fictionalised gameplay-balanced indices"}'::jsonb, created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), updated_at timestamptz NOT NULL DEFAULT timezone('utc',now())
);

CREATE TABLE IF NOT EXISTS public.national_treasury_profiles (
  country_profile_id uuid PRIMARY KEY REFERENCES public.country_economic_profiles(id) ON DELETE CASCADE, treasury_account_id uuid NOT NULL UNIQUE REFERENCES public.financial_accounts(id), currency_code char(3) NOT NULL DEFAULT 'USD', tax_revenue_minor bigint NOT NULL DEFAULT 0, fee_revenue_minor bigint NOT NULL DEFAULT 0, transfers_received_minor bigint NOT NULL DEFAULT 0, grants_paid_minor bigint NOT NULL DEFAULT 0, city_transfers_minor bigint NOT NULL DEFAULT 0, government_spending_minor bigint NOT NULL DEFAULT 0, refunds_minor bigint NOT NULL DEFAULT 0, outstanding_commitments_minor bigint NOT NULL DEFAULT 0, financial_status text NOT NULL DEFAULT 'stable', public_summary_enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), updated_at timestamptz NOT NULL DEFAULT timezone('utc',now())
);

CREATE TABLE IF NOT EXISTS public.tax_jurisdictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), country_profile_id uuid NOT NULL REFERENCES public.country_economic_profiles(id) ON DELETE CASCADE, jurisdiction_name text NOT NULL, jurisdiction_code text NOT NULL UNIQUE, currency_code char(3) NOT NULL DEFAULT 'USD', effective_start_date date NOT NULL DEFAULT CURRENT_DATE, effective_end_date date, status public.tax_jurisdiction_status NOT NULL DEFAULT 'draft', personal_tax_config jsonb NOT NULL DEFAULT '{}', band_tax_config jsonb NOT NULL DEFAULT '{"treatment":"pass_through","allocation_method":"membership_duration"}', company_tax_config jsonb NOT NULL DEFAULT '{}', payroll_config jsonb NOT NULL DEFAULT '{"withholding_enabled":true,"employer_contribution_basis_points":200}', sales_tax_config jsonb NOT NULL DEFAULT '{"settlement_model":"immediate_remittance","pricing":"exclusive"}', withholding_config jsonb NOT NULL DEFAULT '{}', filing_calendar jsonb NOT NULL DEFAULT '{"personal":"annual","corporation":"quarterly","sales_tax":"immediate","payroll":"per_payroll"}', grace_periods jsonb NOT NULL DEFAULT '{"filing_days":14,"payment_days":14}', penalty_config_placeholder jsonb NOT NULL DEFAULT '{}', rounding_rules jsonb NOT NULL DEFAULT '{"mode":"nearest_minor_unit","half":"up"}', metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), updated_at timestamptz NOT NULL DEFAULT timezone('utc',now()), CONSTRAINT tax_jurisdiction_dates CHECK (effective_end_date IS NULL OR effective_end_date >= effective_start_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS tax_one_active_default_jurisdiction_idx ON public.tax_jurisdictions(country_profile_id) WHERE status='active' AND effective_end_date IS NULL;
DO $constraint$ BEGIN ALTER TABLE public.country_economic_profiles ADD CONSTRAINT country_default_tax_jurisdiction_fk FOREIGN KEY (default_tax_jurisdiction_id) REFERENCES public.tax_jurisdictions(id) DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END; $constraint$;

CREATE TABLE IF NOT EXISTS public.tax_entity_registrations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_type public.tax_entity_type NOT NULL, entity_id uuid NOT NULL, jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id), effective_start date NOT NULL DEFAULT CURRENT_DATE, effective_end date, registration_status public.tax_registration_status NOT NULL DEFAULT 'active', tax_identifier text NOT NULL DEFAULT ('TAX-' || upper(substr(gen_random_uuid()::text,1,12))), residency_basis text NOT NULL, last_reviewed_at timestamptz, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), UNIQUE(entity_type, entity_id, jurisdiction_id, effective_start), CONSTRAINT tax_registration_dates CHECK (effective_end IS NULL OR effective_end >= effective_start));
CREATE UNIQUE INDEX IF NOT EXISTS tax_active_entity_registration_idx ON public.tax_entity_registrations(entity_type, entity_id) WHERE registration_status='active' AND effective_end IS NULL;

CREATE TABLE IF NOT EXISTS public.tax_transaction_classifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), transaction_category public.financial_transaction_category NOT NULL, tax_category text NOT NULL, affected_entity_types public.tax_entity_type[] NOT NULL, is_taxable boolean NOT NULL DEFAULT false, income_or_expense_treatment text NOT NULL CHECK (income_or_expense_treatment IN ('income','expense','capital','transfer','excluded')), deductibility text NOT NULL DEFAULT 'none', withholding_eligible boolean NOT NULL DEFAULT false, sales_tax_treatment text NOT NULL DEFAULT 'out_of_scope', timing_basis public.tax_timing_basis NOT NULL DEFAULT 'cash', jurisdiction_source public.tax_jurisdiction_source NOT NULL DEFAULT 'configured_default', reporting_label text NOT NULL, effective_start_date date NOT NULL DEFAULT CURRENT_DATE, effective_end_date date, metadata jsonb NOT NULL DEFAULT '{}', UNIQUE(transaction_category, effective_start_date));

CREATE TABLE IF NOT EXISTS public.personal_income_tax_brackets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id) ON DELETE CASCADE, effective_start_date date NOT NULL DEFAULT CURRENT_DATE, effective_end_date date, lower_bound_minor bigint NOT NULL CHECK (lower_bound_minor >= 0), upper_bound_minor bigint, tax_rate_basis_points integer NOT NULL CHECK (tax_rate_basis_points BETWEEN 0 AND 10000), bracket_order integer NOT NULL, allowance_interaction text NOT NULL DEFAULT 'after_allowance', status public.tax_jurisdiction_status NOT NULL DEFAULT 'active', UNIQUE(jurisdiction_id,effective_start_date,bracket_order), CONSTRAINT personal_tax_bracket_bounds CHECK (upper_bound_minor IS NULL OR upper_bound_minor > lower_bound_minor));
CREATE TABLE IF NOT EXISTS public.personal_tax_allowances (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id) ON DELETE CASCADE, allowance_type text NOT NULL, amount_minor bigint NOT NULL DEFAULT 0 CHECK(amount_minor>=0), phaseout_config jsonb NOT NULL DEFAULT '{}', effective_start_date date NOT NULL DEFAULT CURRENT_DATE, effective_end_date date, status public.tax_jurisdiction_status NOT NULL DEFAULT 'active', metadata jsonb NOT NULL DEFAULT '{}', UNIQUE(jurisdiction_id, allowance_type, effective_start_date));
CREATE TABLE IF NOT EXISTS public.corporation_tax_rules (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id) ON DELETE CASCADE, effective_start_date date NOT NULL DEFAULT CURRENT_DATE, effective_end_date date, flat_rate_basis_points integer NOT NULL DEFAULT 2000 CHECK(flat_rate_basis_points BETWEEN 0 AND 10000), small_profit_rate_basis_points integer, small_profit_threshold_minor bigint, standard_rate_basis_points integer, startup_allowance_minor bigint NOT NULL DEFAULT 0, loss_carry_forward_enabled boolean NOT NULL DEFAULT true, status public.tax_jurisdiction_status NOT NULL DEFAULT 'active', metadata jsonb NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS public.company_tax_losses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE, jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id), tax_period_id uuid, current_period_loss_minor bigint NOT NULL DEFAULT 0, carried_forward_loss_minor bigint NOT NULL DEFAULT 0, loss_used_minor bigint NOT NULL DEFAULT 0, remaining_loss_minor bigint NOT NULL DEFAULT 0, expiry_placeholder date, adjustment_history jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), UNIQUE(company_id,jurisdiction_id,tax_period_id));
CREATE TABLE IF NOT EXISTS public.sales_tax_rules (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id) ON DELETE CASCADE, effective_start_date date NOT NULL DEFAULT CURRENT_DATE, effective_end_date date, tax_style text NOT NULL DEFAULT 'sales_tax' CHECK(tax_style IN ('sales_tax','vat')), pricing_mode text NOT NULL DEFAULT 'exclusive' CHECK(pricing_mode IN ('inclusive','exclusive')), standard_rate_basis_points integer NOT NULL DEFAULT 800 CHECK(standard_rate_basis_points BETWEEN 0 AND 10000), reduced_rate_basis_points integer NOT NULL DEFAULT 400 CHECK(reduced_rate_basis_points BETWEEN 0 AND 10000), zero_rated_categories text[] NOT NULL DEFAULT '{}', exempt_categories text[] NOT NULL DEFAULT '{}', taxable_categories text[] NOT NULL DEFAULT ARRAY['equipment_purchase','merchandise_revenue','recording_studio_payment','rehearsal_payment','ticket_sale','product_sale','service_sale'], city_allocation_basis_points integer NOT NULL DEFAULT 0 CHECK(city_allocation_basis_points BETWEEN 0 AND 10000), status public.tax_jurisdiction_status NOT NULL DEFAULT 'active', metadata jsonb NOT NULL DEFAULT '{}');

CREATE TABLE IF NOT EXISTS public.tax_periods (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_type public.tax_entity_type NOT NULL, entity_id uuid NOT NULL, jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id), tax_type public.tax_type NOT NULL, period_start date NOT NULL, period_end date NOT NULL, filing_due_date date NOT NULL, payment_due_date date NOT NULL, status public.tax_period_status NOT NULL DEFAULT 'open', calculation_version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), finalised_at timestamptz, metadata jsonb NOT NULL DEFAULT '{}', UNIQUE(entity_type,entity_id,jurisdiction_id,tax_type,period_start,period_end), CONSTRAINT tax_period_dates CHECK(period_end >= period_start));
CREATE TABLE IF NOT EXISTS public.tax_assessments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entity_type public.tax_entity_type NOT NULL, entity_id uuid NOT NULL, jurisdiction_id uuid NOT NULL REFERENCES public.tax_jurisdictions(id), tax_type public.tax_type NOT NULL, tax_period_id uuid NOT NULL REFERENCES public.tax_periods(id), gross_taxable_amount_minor bigint NOT NULL DEFAULT 0, allowances_minor bigint NOT NULL DEFAULT 0, deductions_minor bigint NOT NULL DEFAULT 0, adjusted_taxable_amount_minor bigint NOT NULL DEFAULT 0, calculated_tax_minor bigint NOT NULL DEFAULT 0, withheld_tax_minor bigint NOT NULL DEFAULT 0, prior_payments_minor bigint NOT NULL DEFAULT 0, credits_minor bigint NOT NULL DEFAULT 0, penalties_placeholder_minor bigint NOT NULL DEFAULT 0, interest_placeholder_minor bigint NOT NULL DEFAULT 0, refunds_minor bigint NOT NULL DEFAULT 0, final_amount_due_minor bigint NOT NULL DEFAULT 0, refund_due_minor bigint NOT NULL DEFAULT 0, calculation_breakdown jsonb NOT NULL DEFAULT '{}', calculation_version integer NOT NULL DEFAULT 1, status public.tax_assessment_status NOT NULL DEFAULT 'draft', created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), finalised_at timestamptz, replaced_by_assessment_id uuid REFERENCES public.tax_assessments(id));
CREATE UNIQUE INDEX IF NOT EXISTS tax_one_final_assessment_idx ON public.tax_assessments(tax_period_id) WHERE status IN ('finalised','filed','payment_due','partially_paid','paid','refund_due','refunded','overdue');
CREATE TABLE IF NOT EXISTS public.tax_payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assessment_id uuid NOT NULL REFERENCES public.tax_assessments(id), payer_entity_type public.tax_entity_type NOT NULL, payer_entity_id uuid NOT NULL, treasury_country_profile_id uuid NOT NULL REFERENCES public.country_economic_profiles(id), amount_minor bigint NOT NULL CHECK(amount_minor>0), transaction_id uuid UNIQUE REFERENCES public.financial_transactions(id), idempotency_key text NOT NULL UNIQUE, status text NOT NULL DEFAULT 'completed', receipt_reference text NOT NULL DEFAULT ('RCPT-' || upper(substr(gen_random_uuid()::text,1,12))), created_at timestamptz NOT NULL DEFAULT timezone('utc',now()));
CREATE TABLE IF NOT EXISTS public.tax_refunds (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assessment_id uuid NOT NULL REFERENCES public.tax_assessments(id), recipient_entity_type public.tax_entity_type NOT NULL, recipient_entity_id uuid NOT NULL, treasury_country_profile_id uuid NOT NULL REFERENCES public.country_economic_profiles(id), amount_minor bigint NOT NULL CHECK(amount_minor>0), transaction_id uuid UNIQUE REFERENCES public.financial_transactions(id), idempotency_key text NOT NULL UNIQUE, status text NOT NULL DEFAULT 'approved', created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), paid_at timestamptz);
CREATE TABLE IF NOT EXISTS public.tax_statement_lines (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assessment_id uuid NOT NULL REFERENCES public.tax_assessments(id) ON DELETE CASCADE, reporting_label text NOT NULL, transaction_category public.financial_transaction_category, gross_amount_minor bigint NOT NULL DEFAULT 0, taxable_amount_minor bigint NOT NULL DEFAULT 0, deductible_amount_minor bigint NOT NULL DEFAULT 0, withheld_amount_minor bigint NOT NULL DEFAULT 0, explanation text NOT NULL, source_transaction_ids uuid[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT timezone('utc',now()));
CREATE TABLE IF NOT EXISTS public.band_tax_allocations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), band_id uuid NOT NULL REFERENCES public.bands(id) ON DELETE CASCADE, member_profile_id uuid NOT NULL REFERENCES public.profiles(id), tax_period_id uuid NOT NULL REFERENCES public.tax_periods(id), allocation_basis text NOT NULL DEFAULT 'membership_duration', taxable_profit_allocated_minor bigint NOT NULL DEFAULT 0, cash_moved boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), UNIQUE(band_id,member_profile_id,tax_period_id));
CREATE TABLE IF NOT EXISTS public.tax_audit_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_profile_id uuid REFERENCES public.profiles(id), action text NOT NULL, entity_type text NOT NULL, entity_id uuid, previous_value jsonb, new_value jsonb, reason text, created_at timestamptz NOT NULL DEFAULT timezone('utc',now()), metadata jsonb NOT NULL DEFAULT '{}');


ALTER TABLE public.country_economic_profiles ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.country_economic_profiles FROM PUBLIC, anon, authenticated;
ALTER TABLE public.national_treasury_profiles ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.national_treasury_profiles FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_jurisdictions ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_jurisdictions FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_entity_registrations ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_entity_registrations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_transaction_classifications ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_transaction_classifications FROM PUBLIC, anon, authenticated;
ALTER TABLE public.personal_income_tax_brackets ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.personal_income_tax_brackets FROM PUBLIC, anon, authenticated;
ALTER TABLE public.personal_tax_allowances ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.personal_tax_allowances FROM PUBLIC, anon, authenticated;
ALTER TABLE public.corporation_tax_rules ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.corporation_tax_rules FROM PUBLIC, anon, authenticated;
ALTER TABLE public.company_tax_losses ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.company_tax_losses FROM PUBLIC, anon, authenticated;
ALTER TABLE public.sales_tax_rules ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.sales_tax_rules FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_periods ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_periods FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_assessments ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_assessments FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_payments ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_payments FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_refunds ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_refunds FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_statement_lines ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_statement_lines FROM PUBLIC, anon, authenticated;
ALTER TABLE public.band_tax_allocations ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.band_tax_allocations FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.tax_audit_events FROM PUBLIC, anon, authenticated;
-- Private assessment/registration data is service-only until owner-scoped APIs are verified.
REVOKE SELECT ON public.tax_entity_registrations FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.tax_periods FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.tax_assessments FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.tax_payments FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.tax_refunds FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.tax_statement_lines FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.band_tax_allocations FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.tax_audit_events FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.company_tax_losses FROM PUBLIC, anon, authenticated;
-- Generate a unique gameplay code, never merge two countries based on their first letters.
DO $seed$
DECLARE c record; cp uuid; j uuid; code text; salt integer; acct public.financial_accounts;
BEGIN
  FOR c IN SELECT country, count(*) n FROM public.cities
           WHERE country IS NOT NULL AND btrim(country) <> '' GROUP BY country ORDER BY country LOOP
    SELECT id INTO cp FROM public.country_economic_profiles WHERE country_name=c.country ORDER BY id LIMIT 1;
    IF cp IS NULL THEN
      code := upper(substr(regexp_replace(c.country,'[^A-Za-z]','','g')||'XXX',1,3));
      salt := 0;
      WHILE EXISTS (SELECT 1 FROM public.country_economic_profiles WHERE country_code=code) LOOP
        salt:=salt+1;
        IF salt>10000 THEN RAISE EXCEPTION 'Country code exhausted for %',c.country; END IF;
        code:=upper(substr(md5(c.country||':'||salt),1,3));
      END LOOP;
      INSERT INTO public.country_economic_profiles(country_name,country_code,configuration_metadata)
      VALUES(c.country,code,jsonb_build_object('seed','4831','collection_enabled',false)) RETURNING id INTO cp;
    END IF;
    SELECT country_code INTO code FROM public.country_economic_profiles WHERE id=cp;
    IF NOT EXISTS (SELECT 1 FROM public.national_treasury_profiles WHERE country_profile_id=cp) THEN
      acct:=public.get_or_create_primary_financial_account('country',cp,c.country||' national treasury','USD');
      INSERT INTO public.national_treasury_profiles(country_profile_id,treasury_account_id)
      VALUES(cp,acct.id) ON CONFLICT(country_profile_id) DO NOTHING;
    END IF;
    SELECT default_tax_jurisdiction_id INTO j FROM public.country_economic_profiles WHERE id=cp;
    IF j IS NULL THEN
      SELECT id INTO j FROM public.tax_jurisdictions WHERE country_profile_id=cp AND status='active' AND effective_end_date IS NULL;
      IF j IS NULL THEN
        -- Keep new jurisdictions draft until the city-credit/collection policy is approved.
        INSERT INTO public.tax_jurisdictions(country_profile_id,jurisdiction_name,jurisdiction_code,status,metadata)
        VALUES(cp,c.country||' National Tax Jurisdiction',code||'-NAT','draft','{"collection_enabled":false}')
        ON CONFLICT(jurisdiction_code) DO NOTHING RETURNING id INTO j;
        IF j IS NULL THEN
          SELECT id INTO j FROM public.tax_jurisdictions WHERE jurisdiction_code=code||'-NAT' AND country_profile_id=cp;
        END IF;
        IF j IS NULL THEN RAISE EXCEPTION 'Jurisdiction code collision: %',code; END IF;
      END IF;
      UPDATE public.country_economic_profiles SET default_tax_jurisdiction_id=j WHERE id=cp;
    END IF;
    -- Single zero-rate band is the allowance; avoid applying it twice.
    IF NOT EXISTS (SELECT 1 FROM public.personal_income_tax_brackets WHERE jurisdiction_id=j) THEN
      INSERT INTO public.personal_income_tax_brackets(jurisdiction_id,lower_bound_minor,upper_bound_minor,tax_rate_basis_points,bracket_order,status)
      VALUES(j,0,1000000,0,1,'draft'),(j,1000000,5000000,1000,2,'draft'),
      (j,5000000,15000000,2000,3,'draft'),(j,15000000,NULL,3000,4,'draft');
    END IF;
  END LOOP;
END; $seed$;

-- Band home city is explicit; current player travel location is NOT tax residence.
-- Draft registrations cannot initiate collection and never overwrite existing registrations.
INSERT INTO public.tax_entity_registrations(entity_type,entity_id,jurisdiction_id,registration_status,residency_basis)
SELECT 'band',b.id,cp.default_tax_jurisdiction_id,'draft','band_home_city_pending_review'
FROM public.bands b JOIN public.cities c ON c.id=b.home_city_id
JOIN public.country_economic_profiles cp ON cp.country_name=c.country
WHERE cp.default_tax_jurisdiction_id IS NOT NULL
AND NOT EXISTS (SELECT 1 FROM public.tax_entity_registrations tr WHERE tr.entity_type='band' AND tr.entity_id=b.id)
ON CONFLICT DO NOTHING;

COMMIT;
