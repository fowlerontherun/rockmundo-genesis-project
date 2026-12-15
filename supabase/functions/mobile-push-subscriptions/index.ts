import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[1-5][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
const key = /^[A-Za-z0-9_-]+$/;

/** Restrict URLs which the privileged push worker can call. This is an SSRF boundary. */
function allowedEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length < 30 || raw.length > 2048) return false;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && !url.username && !url.password &&
      (!url.port || url.port === "443") && (
        host === "fcm.googleapis.com" ||
        host === "updates.push.services.mozilla.com" ||
        host === "web.push.apple.com" ||
        /^(?:[a-z0-9-]+\.)*notify\.windows\.com$/.test(host)
      );
  } catch { return false; }
}

function safePreferences(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  for (const field of ["messages", "activities", "learning", "quietHours"]) {
    if (typeof input[field] !== "boolean") return null;
  }
  if (typeof input.quietStart !== "string" || !clock.test(input.quietStart) ||
      typeof input.quietEnd !== "string" || !clock.test(input.quietEnd) ||
      typeof input.timezone !== "string" || input.timezone.length > 80) return null;
  try { new Intl.DateTimeFormat("en", { timeZone: input.timezone }); } catch { return null; }
  return {
    enabled: true,
    messages: input.messages,
    activities: input.activities,
    learning: input.learning,
    quiet_hours: input.quietHours,
    quiet_start: input.quietStart,
    quiet_end: input.quietEnd,
    timezone: input.timezone,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  const publicKey = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY");
  const rolloutEnabled = Deno.env.get("MOBILE_PUSH_ENABLED") === "true";
  if (req.method === "GET") return respond({ available: rolloutEnabled && Boolean(publicKey),
    publicKey: rolloutEnabled ? publicKey ?? null : null });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey || !authorization?.startsWith("Bearer ")) {
    return respond({ error: "Unauthorized" }, 401);
  }

  const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: auth, error: authError } = await caller.auth.getUser(authorization.slice(7));
  if (authError || !auth.user) return respond({ error: "Unauthorized" }, 401);
  const service = createClient(url, serviceKey, { auth: { persistSession: false } });

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return respond({ error: "Invalid JSON" }, 400); }
  const { action, profileId, endpoint } = input;
  if ((action !== "signout" && !uuid.test(String(profileId ?? ""))) || !allowedEndpoint(endpoint) ||
      !["subscribe", "update", "status", "unsubscribe", "signout"].includes(String(action))) {
    return respond({ error: "Invalid subscription request" }, 400);
  }

  try {
    const { data: device, error: deviceError } = await service.from("mobile_push_devices")
      .select("id,user_id").eq("endpoint", endpoint).maybeSingle();
    if (deviceError) throw deviceError;
    if (device && device.user_id !== auth.user.id) {
      return respond({ error: "This device subscription belongs to another account. Rotate it first.", code: "rotate_subscription" }, 409);
    }

    if (action === "signout") {
      if (device) {
        const { error } = await service.from("mobile_push_devices")
          .delete().eq("id", device.id).eq("user_id", auth.user.id);
        if (error) throw error;
      }
      return respond({ subscribed: false });
    }

    const { data: profile, error: profileError } = await service.from("profiles")
      .select("id").eq("id", String(profileId)).eq("user_id", auth.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) return respond({ error: "Character is not available to this account" }, 403);

    // Allow cleanup and status for owned inactive characters, but never enable
    // or update a subscription on behalf of an inactive character.
    if (action === "subscribe" || action === "update") {
      const {data: activeId, error: activeError} = await caller.rpc("current_profile_id");
      if (activeError) throw activeError;
      if (activeId !== String(profileId)) return respond({error:"Switch to this character before enabling background alerts"},403);
      if (!rolloutEnabled) return respond({error:"Background push is not enabled yet"},503);
    }
    if (action === "status") {
      if (!device) return respond({ subscribed: false });
      const { data, error } = await service.from("mobile_push_subscriptions")
        .select("id,enabled").eq("device_id", device.id).eq("profile_id", String(profileId)).maybeSingle();
      if (error) throw error;
      return respond({ subscribed: data?.enabled === true });
    }


    if (action === "unsubscribe") {
      if (!device) return respond({ subscribed: false });
      const { error } = await service.from("mobile_push_subscriptions")
        .delete().eq("device_id", device.id).eq("profile_id", String(profileId));
      if (error) throw error;
      const { count, error: countError } = await service.from("mobile_push_subscriptions")
        .select("id", { head: true, count: "exact" }).eq("device_id", device.id);
      if (countError) throw countError;
      if (!count) {
        const { error: deleteError } = await service.from("mobile_push_devices")
          .delete().eq("id", device.id).eq("user_id", auth.user.id);
        if (deleteError) throw deleteError;
      }
      return respond({ subscribed: false, hasOtherProfiles: Boolean(count) });
    }

    const preferences = safePreferences(input.preferences);
    if (!preferences) return respond({ error: "Invalid notification preferences" }, 400);

    let deviceId = device?.id;
    if (action === "subscribe") {
      const keys = input.keys as Record<string, unknown> | undefined;
      if (!keys || typeof keys.p256dh !== "string" || typeof keys.auth !== "string" ||
          !key.test(keys.p256dh) || keys.p256dh.length < 40 || keys.p256dh.length > 256 ||
          !key.test(keys.auth) || keys.auth.length < 12 || keys.auth.length > 256) {
        return respond({ error: "Invalid Web Push encryption keys" }, 400);
      }
      if (!deviceId) {
        const { count, error: countError } = await service.from("mobile_push_devices")
          .select("id", { head: true, count: "exact" }).eq("user_id", auth.user.id);
        if (countError) throw countError;
        if ((count ?? 0) >= 10) return respond({ error: "Device limit reached. Remove an older subscription." }, 409);
        const { data: inserted, error } = await service.from("mobile_push_devices").insert({
          user_id: auth.user.id, endpoint, p256dh: keys.p256dh, auth_secret: keys.auth,
        }).select("id").single();
        if (error) throw error;
        deviceId = inserted.id;
      } else {
        const { error } = await service.from("mobile_push_devices").update({
          p256dh: keys.p256dh, auth_secret: keys.auth, updated_at: new Date().toISOString(),
        }).eq("id", deviceId).eq("user_id", auth.user.id);
        if (error) throw error;
      }
    }
    if (!deviceId) return respond({ error: "Subscribe this device before changing preferences" }, 404);
    if (action === "update") {
      const { data, error } = await service.from("mobile_push_subscriptions").update(preferences)
        .eq("device_id", deviceId).eq("profile_id", String(profileId)).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return respond({ error: "Subscription not found" }, 404);
    } else {
      const { error } = await service.from("mobile_push_subscriptions").upsert({
        device_id: deviceId, profile_id: String(profileId), ...preferences,
      }, { onConflict: "device_id,profile_id" });
      if (error) throw error;
    }
    return respond({ subscribed: true });
  } catch (error) {
    console.error("Mobile push subscription operation failed", error instanceof Error ? error.message : "unknown");
    return respond({ error: "Subscription service unavailable" }, 503);
  }
});
