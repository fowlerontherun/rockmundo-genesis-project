-- Phase 2B: private, device-bound Web Push delivery. No notifications are sent
-- until the two Edge Functions, VAPID secrets and dispatcher cron are deployed.
-- All three tables are server-only: clients must use the authenticated
-- mobile-push-subscriptions Edge Function, which verifies profile ownership.

CREATE TABLE public.mobile_push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (char_length(endpoint) BETWEEN 30 AND 2048 AND endpoint LIKE 'https://%'),
  p256dh text NOT NULL CHECK (char_length(p256dh) BETWEEN 40 AND 256),
  auth_secret text NOT NULL CHECK (char_length(auth_secret) BETWEEN 12 AND 256),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mobile_push_devices_user_idx ON public.mobile_push_devices(user_id);
ALTER TABLE public.mobile_push_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_push_devices FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.mobile_push_devices TO service_role;

CREATE TABLE public.mobile_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.mobile_push_devices(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  messages boolean NOT NULL DEFAULT true,
  activities boolean NOT NULL DEFAULT true,
  learning boolean NOT NULL DEFAULT true,
  quiet_hours boolean NOT NULL DEFAULT true,
  quiet_start time NOT NULL DEFAULT '22:00',
  quiet_end time NOT NULL DEFAULT '08:00',
  timezone text NOT NULL DEFAULT 'UTC' CHECK (char_length(timezone) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(device_id, profile_id)
);
CREATE INDEX mobile_push_subscriptions_profile_idx ON public.mobile_push_subscriptions(profile_id);
ALTER TABLE public.mobile_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_push_subscriptions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.mobile_push_subscriptions TO service_role;

CREATE FUNCTION public.mobile_push_validate_timezone()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name = NEW.timezone) THEN
    RAISE EXCEPTION 'Unsupported time zone' USING ERRCODE = '22023';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER mobile_push_validate_timezone
  BEFORE INSERT OR UPDATE ON public.mobile_push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.mobile_push_validate_timezone();

CREATE TABLE public.mobile_push_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.mobile_push_subscriptions(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('message', 'activity', 'course')),
  source_key text NOT NULL CHECK (char_length(source_key) BETWEEN 1 AND 160),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 4),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(subscription_id, kind, source_key)
);
CREATE INDEX mobile_push_outbox_due_idx ON public.mobile_push_outbox(next_attempt_at, created_at)
  WHERE status IN ('pending', 'sending');
ALTER TABLE public.mobile_push_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_push_outbox FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.mobile_push_outbox TO service_role;

-- An opt-out or changed quiet-hour window must not leave earlier queued
-- messages waiting to be sent when someone turns alerts back on.
CREATE FUNCTION public.mobile_push_clear_queued_after_preference_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF (OLD.enabled, OLD.messages, OLD.activities, OLD.learning,
      OLD.quiet_hours, OLD.quiet_start, OLD.quiet_end, OLD.timezone)
     IS DISTINCT FROM
     (NEW.enabled, NEW.messages, NEW.activities, NEW.learning,
      NEW.quiet_hours, NEW.quiet_start, NEW.quiet_end, NEW.timezone) THEN
    DELETE FROM public.mobile_push_outbox
    WHERE subscription_id = NEW.id AND status IN ('pending', 'sending');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER mobile_push_clear_queued_after_preference_change
  AFTER UPDATE ON public.mobile_push_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.mobile_push_clear_queued_after_preference_change();

-- Match the dispatcher scans; keep these partial indexes narrow because the
-- source tables are large and their non-push events need no extra index cost.
CREATE INDEX IF NOT EXISTS mobile_push_message_source_idx
  ON public.notifications(user_id, profile_id, created_at DESC) WHERE type = 'direct_message';
CREATE INDEX IF NOT EXISTS mobile_push_legacy_dm_source_idx
  ON public.direct_messages(recipient_profile_id, created_at DESC)
  WHERE conversation_id IS NULL AND deleted_at IS NULL AND read_at IS NULL AND moderation_state = 'visible';
CREATE INDEX IF NOT EXISTS mobile_push_course_source_idx
  ON public.player_university_enrollments(profile_id, updated_at DESC) WHERE status = 'completed';
CREATE INDEX IF NOT EXISTS mobile_push_activity_source_idx
  ON public.player_scheduled_activities(profile_id, scheduled_start)
  WHERE status = 'scheduled';

CREATE FUNCTION public.mobile_push_is_quiet(local_time time, start_time time, end_time time)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN start_time = end_time THEN false
              WHEN start_time < end_time THEN local_time >= start_time AND local_time < end_time
              ELSE local_time >= start_time OR local_time < end_time END;
$$;
REVOKE ALL ON FUNCTION public.mobile_push_is_quiet(time,time,time) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mobile_push_is_quiet(time,time,time) TO service_role;

-- Called only with a service-role JWT by the independently scheduled dispatcher.
-- The event's own timestamp determines quiet-hour suppression, so an alert
-- generated during quiet hours cannot resurface after quiet hours end.
CREATE FUNCTION public.enqueue_mobile_push_events()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_count integer := 0; v_inserted integer;
BEGIN
  INSERT INTO public.mobile_push_outbox(subscription_id, kind, source_key)
  SELECT s.id, 'message', n.id::text
  FROM public.mobile_push_subscriptions s
  JOIN public.mobile_push_devices d ON d.id = s.device_id
  JOIN public.profiles p ON p.id = s.profile_id AND p.user_id = d.user_id
  JOIN public.notifications n ON n.user_id = d.user_id AND n.profile_id = s.profile_id
  WHERE s.enabled AND s.messages AND n.type = 'direct_message'
    AND n.created_at >= greatest(now() - interval '15 minutes', s.created_at)
    AND n.created_at <= now()
    AND (NOT s.quiet_hours OR NOT public.mobile_push_is_quiet(
      (n.created_at AT TIME ZONE s.timezone)::time, s.quiet_start, s.quiet_end))
  ON CONFLICT(subscription_id, kind, source_key) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT; v_count := v_count + v_inserted;

  -- The legacy unlinked send path does not write notifications. Linked DM
  -- sends are intentionally excluded so conversation mutes remain authoritative.
  INSERT INTO public.mobile_push_outbox(subscription_id, kind, source_key)
  SELECT s.id, 'message', 'legacy:' || dm.id::text
  FROM public.mobile_push_subscriptions s
  JOIN public.mobile_push_devices d ON d.id = s.device_id
  JOIN public.profiles p ON p.id = s.profile_id AND p.user_id = d.user_id
  JOIN public.direct_messages dm ON dm.recipient_profile_id = s.profile_id
  WHERE s.enabled AND s.messages AND dm.conversation_id IS NULL
    AND dm.read_at IS NULL AND dm.deleted_at IS NULL AND dm.moderation_state = 'visible'
    AND dm.created_at >= greatest(now() - interval '15 minutes', s.created_at)
    AND dm.created_at <= now()
    AND (NOT s.quiet_hours OR NOT public.mobile_push_is_quiet(
      (dm.created_at AT TIME ZONE s.timezone)::time, s.quiet_start, s.quiet_end))
  ON CONFLICT(subscription_id, kind, source_key) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT; v_count := v_count + v_inserted;

  INSERT INTO public.mobile_push_outbox(subscription_id, kind, source_key)
  SELECT s.id, 'course', e.id::text
  FROM public.mobile_push_subscriptions s
  JOIN public.mobile_push_devices d ON d.id = s.device_id
  JOIN public.profiles p ON p.id = s.profile_id AND p.user_id = d.user_id
  JOIN public.player_university_enrollments e ON e.profile_id = s.profile_id
  WHERE s.enabled AND s.learning AND e.status = 'completed'
    AND e.actual_completion_date IS NOT NULL AND e.updated_at IS NOT NULL
    AND e.updated_at >= greatest(now() - interval '15 minutes', s.created_at)
    AND e.updated_at <= now()
    AND (NOT s.quiet_hours OR NOT public.mobile_push_is_quiet(
      (e.updated_at AT TIME ZONE s.timezone)::time, s.quiet_start, s.quiet_end))
  ON CONFLICT(subscription_id, kind, source_key) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT; v_count := v_count + v_inserted;

  INSERT INTO public.mobile_push_outbox(subscription_id, kind, source_key)
  SELECT s.id, 'activity', a.id::text || ':' || a.scheduled_start::text
  FROM public.mobile_push_subscriptions s
  JOIN public.mobile_push_devices d ON d.id = s.device_id
  JOIN public.profiles p ON p.id = s.profile_id AND p.user_id = d.user_id
  JOIN public.player_scheduled_activities a ON a.profile_id = s.profile_id
  WHERE s.enabled AND s.activities AND a.status = 'scheduled'
    AND a.scheduled_start > now() AND a.scheduled_start <= now() + interval '15 minutes'
    AND coalesce(a.metadata->>'date_only', 'false') <> 'true'
    AND (NOT s.quiet_hours OR NOT public.mobile_push_is_quiet(
      ((a.scheduled_start - interval '15 minutes') AT TIME ZONE s.timezone)::time,
      s.quiet_start, s.quiet_end))
  ON CONFLICT(subscription_id, kind, source_key) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT; v_count := v_count + v_inserted;

  UPDATE public.mobile_push_outbox SET status = 'failed', updated_at = now()
    WHERE status = 'sending' AND attempts >= 4 AND lease_until < now();
  UPDATE public.mobile_push_outbox SET status = 'failed', updated_at = now()
    WHERE status IN ('pending', 'sending') AND created_at < now() - interval '30 minutes';
  -- Suppress unsent work during newly-entered quiet hours, rather than
  -- delivering the alert the next morning when the window ends.
  UPDATE public.mobile_push_outbox o SET status = 'failed', updated_at = now()
  FROM public.mobile_push_subscriptions s
  WHERE o.subscription_id = s.id AND o.status IN ('pending', 'sending')
    AND s.quiet_hours AND public.mobile_push_is_quiet(
      (now() AT TIME ZONE s.timezone)::time, s.quiet_start, s.quiet_end);
  DELETE FROM public.mobile_push_outbox
    WHERE status IN ('sent', 'failed') AND created_at < now() - interval '30 days';
  RETURN v_count;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_mobile_push_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_mobile_push_events() TO service_role;

-- Atomic queue leasing prevents parallel dispatcher invocations from sending
-- the same job concurrently. A crashed worker can retry an expired lease.
CREATE FUNCTION public.claim_mobile_push_batch(p_limit integer DEFAULT 50)
RETURNS TABLE(job_id uuid, endpoint text, p256dh text, auth_secret text,
              kind text, source_key text, attempts integer)
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH chosen AS (
    SELECT o.id FROM public.mobile_push_outbox o
    JOIN public.mobile_push_subscriptions s ON s.id = o.subscription_id
    JOIN public.mobile_push_devices d ON d.id = s.device_id
    JOIN public.profiles p ON p.id = s.profile_id AND p.user_id = d.user_id
    WHERE s.enabled AND ((o.kind = 'message' AND s.messages) OR
      (o.kind = 'activity' AND s.activities) OR (o.kind = 'course' AND s.learning))
      AND o.attempts < 4
      AND ((o.status = 'pending' AND o.next_attempt_at <= now()) OR
           (o.status = 'sending' AND o.lease_until < now()))
    ORDER BY o.created_at, o.id LIMIT least(greatest(p_limit, 1), 100)
    FOR UPDATE OF o SKIP LOCKED
  ), leased AS (
    UPDATE public.mobile_push_outbox o
    SET status = 'sending', attempts = o.attempts + 1,
        lease_until = now() + interval '2 minutes', updated_at = now()
    FROM chosen WHERE o.id = chosen.id
    RETURNING o.id, o.subscription_id, o.kind, o.source_key, o.attempts
  )
  SELECT l.id, d.endpoint, d.p256dh, d.auth_secret, l.kind, l.source_key, l.attempts
  FROM leased l
  JOIN public.mobile_push_subscriptions s ON s.id = l.subscription_id
  JOIN public.mobile_push_devices d ON d.id = s.device_id;
$$;
REVOKE ALL ON FUNCTION public.claim_mobile_push_batch(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_mobile_push_batch(integer) TO service_role;
