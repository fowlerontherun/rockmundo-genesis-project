import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import webpush from "npm:web-push@3.6.7";

interface Delivery {
  job_id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  kind: "message" | "activity" | "course";
  source_key: string;
  attempts: number;
}

function safePushEndpoint(raw: string) {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && !url.username && !url.password && (!url.port || url.port === "443") &&
      (host === "fcm.googleapis.com" || host === "updates.push.services.mozilla.com" ||
       host === "web.push.apple.com" || /^(?:[a-z0-9-]+\.)*notify\.windows\.com$/.test(host));
  } catch { return false; }
}

function sameSecret(left: string, right: string) {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length || a.length < 32) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

const message = {
  message: { title: "New RockMundo message", body: "You have a new conversation message.", url: "/mobile/chat?room=friends" },
  activity: { title: "Activity starting soon", body: "An activity is starting shortly. Check your schedule.", url: "/mobile" },
  course: { title: "Course completed", body: "A university course has finished. View your learning progress.", url: "/mobile/education" },
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const expected = Deno.env.get("MOBILE_PUSH_DISPATCH_SECRET");
  if (!expected || !sameSecret(req.headers.get("x-mobile-push-token") ?? "", expected)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("WEB_PUSH_VAPID_SUBJECT");
  if (Deno.env.get("MOBILE_PUSH_ENABLED") !== "true" ||
      !url || !serviceRole || !publicKey || !privateKey || !subject) {
    return new Response("Push worker not configured", { status: 503 });
  }

  const supabase = createClient(url, serviceRole, { auth: { persistSession: false } });
  webpush.setVapidDetails(subject, publicKey, privateKey);
  try {
    const queued = await supabase.rpc("enqueue_mobile_push_events");
    if (queued.error) throw queued.error;
    const claimed = await supabase.rpc("claim_mobile_push_batch", { p_limit: 50 });
    if (claimed.error) throw claimed.error;
    const deliveries = (claimed.data ?? []) as Delivery[];
    let sent = 0;
    let retried = 0;
    let dropped = 0;

    const mark = async (job: Delivery, status: "sent" | "pending" | "failed", reason?: string) => {
      const backoff = Math.min(30, 2 ** job.attempts);
      const { error } = await supabase.from("mobile_push_outbox").update({
        status,
        lease_until: null,
        updated_at: new Date().toISOString(),
        ...(status === "sent" ? { sent_at: new Date().toISOString() } : {}),
        ...(status === "pending" ? { next_attempt_at: new Date(Date.now() + backoff * 60_000).toISOString() } : {}),
      }).eq("id", job.job_id).eq("status", "sending");
      if (error) console.error("Could not settle mobile push job", job.job_id, reason ?? status);
    };

    const deliver = async (job: Delivery) => {
      if (!safePushEndpoint(job.endpoint)) {
        await mark(job, "failed", "Untrusted push host"); dropped++; return;
      }
      let expiresAt: number | undefined;
      if (job.kind === "activity") {
        // Never send a reminder for a cancelled, moved or already-started item.
        const separator = job.source_key.indexOf(":");
        const activityId = separator < 0 ? "" : job.source_key.slice(0, separator);
        const start = Date.parse(job.source_key.slice(separator + 1));
        if (!activityId || !Number.isFinite(start) || start <= Date.now()) {
          await mark(job, "failed", "Expired activity"); dropped++; return;
        }
        const { data, error } = await supabase.from("player_scheduled_activities")
          .select("status,scheduled_start").eq("id", activityId).maybeSingle();
        if (error || !data || data.status !== "scheduled" || Date.parse(data.scheduled_start) !== start) {
          await mark(job, "failed", "Changed activity"); dropped++; return;
        }
        expiresAt = start;
      }

      // Recheck immediately before delivery: leases can outlive preference or membership changes.
      const eligibility = await supabase.rpc("mobile_push_delivery_allowed", {p_job_id:job.job_id,p_endpoint:job.endpoint});
      if (eligibility.error) { await mark(job, job.attempts>=4?"failed":"pending", "Eligibility unavailable"); retried++; return; }
      if (eligibility.data !== true) { await mark(job,"failed","No longer eligible"); dropped++; return; }
      const notification = message[job.kind];
      const payload = JSON.stringify({ ...notification,
        tag: `rockmundo-${job.kind}-${job.source_key}`,
        ...(expiresAt ? { expiresAt } : {}),
      });
      try {
        await webpush.sendNotification({
          endpoint: job.endpoint,
          keys: { p256dh: job.p256dh, auth: job.auth_secret },
        }, payload, { TTL: job.kind === "activity" ? 900 : 3600, urgency: "normal" });
        await mark(job, "sent"); sent++;
      } catch (error) {
        const statusCode = typeof error === "object" && error && "statusCode" in error
          ? Number(error.statusCode) : null;
        if (statusCode === 404 || statusCode === 410) {
          // An expired browser endpoint invalidates all profiles on that device.
          const { error: removeError } = await supabase.from("mobile_push_devices")
            .delete().eq("endpoint", job.endpoint);
          if (removeError) console.error("Could not remove expired device", removeError.message);
          dropped++;
        } else {
          await mark(job, job.attempts >= 4 || (statusCode !== null && statusCode >= 400 && statusCode < 500)
            ? "failed" : "pending", "Delivery rejected");
          retried++;
        }
      }
    };

    // Limit outbound concurrency; push services are external rate-limited APIs.
    for (let index = 0; index < deliveries.length; index += 5) {
      await Promise.all(deliveries.slice(index, index + 5).map(deliver));
    }

    return Response.json({ enqueued: queued.data ?? 0, claimed: deliveries.length, sent, retried, dropped });
  } catch (error) {
    console.error("Mobile push dispatch failed", error instanceof Error ? error.message : "unknown");
    return new Response("Push dispatch failed", { status: 503 });
  }
});
