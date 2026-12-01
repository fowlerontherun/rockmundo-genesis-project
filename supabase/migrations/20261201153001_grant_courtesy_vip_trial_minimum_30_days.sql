-- Goodwill for the free VIP trial identity incident, 2026-12-01.
-- Guarantee a minimum of 30 days of usable trial from deployment time for
-- impacted accounts. Never modify paid or gifted subscriptions, and never
-- shorten an existing trial. Audit *every* account, including those already
-- over 30 days, so rerunning the migration cannot create a rolling extension.

CREATE TABLE IF NOT EXISTS public.vip_trial_courtesy_audit (
  user_id uuid PRIMARY KEY,
  subscription_id uuid NOT NULL,
  previous_expires_at timestamptz NOT NULL,
  resulting_expires_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vip_trial_courtesy_never_shortens
    CHECK (resulting_expires_at >= previous_expires_at)
);

ALTER TABLE public.vip_trial_courtesy_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vip_trial_courtesy_audit FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.vip_trial_courtesy_audit IS
  'One-time account-level audit for the minimum 30-day courtesy VIP trial after the 2026-12-01 entitlement repair.';

WITH target AS MATERIALIZED (
  -- A few accounts have multiple live trial rows. Extend only their latest
  -- trial, the one the VIP status hook will choose after this migration.
  SELECT DISTINCT ON (v.user_id)
    v.id AS subscription_id,
    v.user_id,
    v.expires_at AS previous_expires_at
  FROM public.vip_subscriptions v
  JOIN (
    SELECT DISTINCT corrected_user_id
    FROM public.vip_trial_identity_repair_audit
  ) repaired ON repaired.corrected_user_id = v.user_id
  WHERE v.subscription_type = 'trial'
    AND v.status = 'active'
    AND v.starts_at <= now()
    AND v.expires_at > now()
    AND NOT EXISTS (
      SELECT 1 FROM public.vip_subscriptions entitlement
      WHERE entitlement.user_id = v.user_id
        AND entitlement.subscription_type IN ('paid', 'gifted')
        AND entitlement.status = 'active'
        AND entitlement.starts_at <= now()
        AND entitlement.expires_at > now()
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.vip_trial_courtesy_audit prior
      WHERE prior.user_id = v.user_id
    )
  ORDER BY v.user_id, v.expires_at DESC, v.id
), extended AS (
  UPDATE public.vip_subscriptions v
     SET expires_at = now() + interval '30 days',
         updated_at = now()
    FROM target t
   WHERE v.id = t.subscription_id
     AND t.previous_expires_at < now() + interval '30 days'
  RETURNING v.id AS subscription_id, v.expires_at AS resulting_expires_at
)
INSERT INTO public.vip_trial_courtesy_audit (
  user_id, subscription_id, previous_expires_at, resulting_expires_at
)
SELECT
  t.user_id,
  t.subscription_id,
  t.previous_expires_at,
  COALESCE(e.resulting_expires_at, t.previous_expires_at)
FROM target t
LEFT JOIN extended e ON e.subscription_id = t.subscription_id
ON CONFLICT (user_id) DO NOTHING;
