-- Read-only operator report: the first seven days after the 2026-12-01 VIP courtesy repair.
-- Run with a trusted database operator connection, not through a public client.
-- All event metrics count unique affected accounts; no individual data is returned.
-- Open tracking records only the first visit per UTC day and can undercount same-day returns.
WITH cohort AS (
  SELECT user_id, recorded_at
  FROM public.vip_trial_courtesy_audit
), windowed AS (
  SELECT c.*, least(now(), recorded_at + interval '7 days') AS until_at
  FROM cohort c
)
SELECT
  now() AS measured_at,
  (SELECT count(*) FROM auth.users WHERE deleted_at IS NULL AND NOT coalesce(is_anonymous, false)) AS registered_accounts,
  (SELECT count(DISTINCT d.user_id) FROM public.player_engagement_days d JOIN auth.users a ON a.id=d.user_id WHERE a.deleted_at IS NULL AND NOT coalesce(a.is_anonymous,false) AND d.activity_date BETWEEN (now() AT TIME ZONE 'UTC')::date - 6 AND (now() AT TIME ZONE 'UTC')::date) AS tracked_active_7_utc_days,
  (SELECT min(first_seen_at) FROM public.player_engagement_days) AS tracking_since,
  count(*) AS affected_accounts,
  min(c.recorded_at) AS observation_started_at,
  max(c.recorded_at + interval '7 days') AS observation_ends_at,
  coalesce(bool_and(now() >= c.recorded_at + interval '7 days'), false) AS window_complete,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM public.player_engagement_days d
    WHERE d.user_id=c.user_id AND d.first_seen_at>=c.recorded_at AND d.first_seen_at<c.until_at
  )) AS observed_return_accounts,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.user_id=c.user_id AND n.metadata->>'event_key'='server:vip_trial_restored:20261201'
      AND n.read_at>=c.recorded_at AND n.read_at<c.until_at
  )) AS restoration_notice_read_accounts,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM public.recording_sessions r
    WHERE r.user_id=c.user_id AND r.created_at>=c.recorded_at AND r.created_at<c.until_at
  )) AS new_recording_session_accounts,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM public.player_feedback_pulses f
    WHERE f.user_id=c.user_id AND f.created_at>=c.recorded_at AND f.created_at<c.until_at
  )) AS feedback_accounts,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM public.chat_messages m
    WHERE m.user_id=c.user_id AND m.channel='world' AND m.created_at>=c.recorded_at AND m.created_at<c.until_at
  )) AS world_chat_accounts,
  count(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM public.vip_subscriptions v
    WHERE v.user_id=c.user_id AND v.subscription_type='paid' AND v.stripe_subscription_id IS NOT NULL
      AND v.starts_at>=c.recorded_at AND v.starts_at<c.until_at
  )) AS stripe_linked_paid_start_accounts
FROM windowed c;
