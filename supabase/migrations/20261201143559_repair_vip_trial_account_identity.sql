-- VIP trials belong to auth accounts, not individual character/profile IDs.
-- Repair only still-live trial entitlements. Leave paid/gifted subscriptions and
-- historical expired/cancelled rows untouched so previous decisions are preserved.

-- Keep an auditable mapping of each corrected subscription and its former ID.
-- The table is intentionally not exposed to client roles.
CREATE TABLE IF NOT EXISTS public.vip_trial_identity_repair_audit (
  subscription_id uuid PRIMARY KEY,
  former_profile_id uuid NOT NULL,
  corrected_user_id uuid NOT NULL,
  repaired_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vip_trial_identity_repair_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vip_trial_identity_repair_audit FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.vip_trial_identity_repair_audit IS
  'Audit trail for repairing VIP trial subscriptions incorrectly linked to profile IDs.';

-- A profile is a character, so grant at most one trial per account, even if
-- multiple profiles are created. The auth-user row lock serialises concurrent
-- character creation for the same account.
CREATE OR REPLACE FUNCTION public.grant_vip_trial_on_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  PERFORM 1 FROM auth.users WHERE id = NEW.user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Prevent a second trial for an account with an existing entitlement or
  -- purchase, including expired ones; do not overwrite any paid or gift row.
  IF EXISTS (
    SELECT 1 FROM public.vip_subscriptions v WHERE v.user_id = NEW.user_id
  ) OR EXISTS (
    -- Older trial rows may still hold a character ID rather than an account ID.
    SELECT 1
    FROM public.vip_subscriptions v
    JOIN public.profiles p ON p.id = v.user_id
    WHERE p.user_id = NEW.user_id AND v.subscription_type = 'trial'
  ) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.vip_subscriptions (
    user_id, status, subscription_type, starts_at, expires_at
  ) VALUES (
    NEW.user_id, 'active', 'trial', now(), now() + INTERVAL '2 months'
  );

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.grant_vip_trial_on_signup() FROM PUBLIC, anon, authenticated;

-- This statement is atomic: if the audit insert fails, the subscription
-- updates roll back. The existing VIP-sync trigger updates profile.is_vip.
WITH repaired AS (
  UPDATE public.vip_subscriptions v
     SET user_id = p.user_id,
         updated_at = now()
    FROM public.profiles p
    JOIN auth.users a ON a.id = p.user_id
   WHERE v.user_id = p.id
     AND v.subscription_type = 'trial'
     AND v.status = 'active'
     AND v.starts_at <= now()
     AND v.expires_at > now()
     AND NOT EXISTS (
       SELECT 1 FROM public.vip_trial_identity_repair_audit audit
       WHERE audit.subscription_id = v.id
     )
  RETURNING v.id AS subscription_id,
            p.id AS former_profile_id,
            p.user_id AS corrected_user_id
)
INSERT INTO public.vip_trial_identity_repair_audit (
  subscription_id, former_profile_id, corrected_user_id
)
SELECT subscription_id, former_profile_id, corrected_user_id
FROM repaired;
