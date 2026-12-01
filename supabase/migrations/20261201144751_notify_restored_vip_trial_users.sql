-- One-time, account-wide in-game note for players whose free VIP trial was
-- previously tied to a character ID. Do not email them or alter trial dates.
-- The event key and existing unique notification index make reruns harmless.
INSERT INTO public.notifications (
  user_id,
  profile_id,
  category,
  type,
  title,
  message,
  action_path,
  metadata
)
SELECT DISTINCT
  audit.corrected_user_id,
  NULL::uuid,
  'system',
  'info',
  'Your free VIP trial is working!',
  'An issue hid your free VIP trial. We have fixed it, and your remaining trial time is available. Open Today to explore VIP perks, visit the studio, and answer our optional one-tap feedback question. Sorry for the mix-up!',
  '/home',
  jsonb_build_object(
    'event_key', 'server:vip_trial_restored:20261201',
    'source', 'vip_trial_identity_repair',
    'kind', 'account_notice'
  )
FROM public.vip_trial_identity_repair_audit audit
JOIN auth.users account ON account.id = audit.corrected_user_id
WHERE EXISTS (
  SELECT 1
  FROM public.vip_subscriptions v
  WHERE v.user_id = audit.corrected_user_id
    AND v.subscription_type = 'trial'
    AND v.status = 'active'
    AND v.starts_at <= now()
    AND v.expires_at > now()
)
ON CONFLICT DO NOTHING;
