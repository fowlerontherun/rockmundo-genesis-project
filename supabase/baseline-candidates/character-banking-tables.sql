-- PROVISIONAL TABLE-ONLY BASELINE SLICE. NOT A MIGRATION OR LIVE PATCH.
-- Source: live catalogue, 2026-12-27. Requires public.profiles first.
-- Deliberately excludes routine bodies and existing ACL/policy/trigger replay;
-- those are separate approval gates. Fail closed: no client table privileges.
-- Do not combine this with a pg_dump that already creates these four tables.
-- Only use as a reviewed candidate in an empty isolated database.
CREATE TABLE public.bank_accounts (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  profile_id uuid NOT NULL,
  account_type text NOT NULL,
  provider_name text DEFAULT 'RockMundo Bank'::text NOT NULL,
  currency_code text DEFAULT 'USD'::text NOT NULL,
  balance_minor bigint DEFAULT 0 NOT NULL,
  annual_rate_bps integer DEFAULT 0 NOT NULL,
  status text DEFAULT 'active'::text NOT NULL,
  maturity_date timestamp with time zone,
  locked_until timestamp with time zone,
  nickname text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  opening_idempotency_key text,
  opening_request jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE TABLE public.bank_transactions (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  account_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  tx_type text NOT NULL,
  amount_minor bigint NOT NULL,
  balance_after_minor bigint NOT NULL,
  currency_code text DEFAULT 'USD'::text NOT NULL,
  description text,
  related_account_id uuid,
  related_band_id uuid,
  related_goal_id uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  operation_idempotency_key text,
  operation_request jsonb DEFAULT '{}'::jsonb NOT NULL
);

CREATE TABLE public.player_banking_operations (
  profile_id uuid NOT NULL,
  idempotency_key text NOT NULL,
  operation_type text NOT NULL,
  request_payload jsonb NOT NULL,
  response_payload jsonb,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  completed_at timestamp with time zone
);

CREATE TABLE public.savings_goals (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  profile_id uuid NOT NULL,
  linked_account_id uuid,
  name text NOT NULL,
  target_minor bigint NOT NULL,
  current_minor bigint DEFAULT 0 NOT NULL,
  currency_code text DEFAULT 'USD'::text NOT NULL,
  target_date date,
  status text DEFAULT 'active'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.bank_accounts ADD CONSTRAINT bank_accounts_account_type_check CHECK ((account_type = ANY (ARRAY['current'::text, 'savings'::text, 'fixed_deposit'::text])));

ALTER TABLE public.bank_accounts ADD CONSTRAINT bank_accounts_pkey PRIMARY KEY (id);

ALTER TABLE public.bank_transactions ADD CONSTRAINT bank_transactions_pkey PRIMARY KEY (id);

ALTER TABLE public.bank_transactions ADD CONSTRAINT bank_transactions_tx_type_check CHECK ((tx_type = ANY (ARRAY['deposit'::text, 'withdrawal'::text, 'transfer_in'::text, 'transfer_out'::text, 'interest'::text, 'fee'::text, 'band_deposit'::text, 'goal_contribution'::text])));

ALTER TABLE public.player_banking_operations ADD CONSTRAINT player_banking_operations_operation_type_check CHECK ((operation_type = ANY (ARRAY['open_account'::text, 'wallet_deposit'::text, 'wallet_withdrawal'::text, 'account_transfer'::text])));

ALTER TABLE public.player_banking_operations ADD CONSTRAINT player_banking_operations_pkey PRIMARY KEY (profile_id, idempotency_key);

ALTER TABLE public.savings_goals ADD CONSTRAINT savings_goals_pkey PRIMARY KEY (id);

ALTER TABLE public.savings_goals ADD CONSTRAINT savings_goals_target_minor_check CHECK ((target_minor > 0));

ALTER TABLE public.bank_transactions ADD CONSTRAINT bank_transactions_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.bank_accounts(id) ON DELETE CASCADE;

ALTER TABLE public.player_banking_operations ADD CONSTRAINT player_banking_operations_profile_id_fkey FOREIGN KEY (profile_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.savings_goals ADD CONSTRAINT savings_goals_linked_account_id_fkey FOREIGN KEY (linked_account_id) REFERENCES public.bank_accounts(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX bank_accounts_profile_opening_key_uidx ON public.bank_accounts USING btree (profile_id, opening_idempotency_key) WHERE (opening_idempotency_key IS NOT NULL);

CREATE INDEX idx_bank_accounts_profile ON public.bank_accounts USING btree (profile_id);

CREATE INDEX bank_transactions_profile_created_idx ON public.bank_transactions USING btree (profile_id, created_at DESC, id DESC);

CREATE INDEX idx_bank_tx_account ON public.bank_transactions USING btree (account_id, created_at DESC);

CREATE INDEX idx_bank_tx_profile ON public.bank_transactions USING btree (profile_id, created_at DESC);

CREATE INDEX idx_savings_goals_profile ON public.savings_goals USING btree (profile_id);

ALTER TABLE public.bank_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bank_transactions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.player_banking_operations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.bank_accounts, public.bank_transactions,
  public.player_banking_operations, public.savings_goals FROM PUBLIC, anon, authenticated;
