import { supabase } from "@/integrations/supabase/client";
import type { MobileAlertPreferences } from "./mobileAlerts";

interface PushConfig { available: boolean; publicKey: string | null }
interface PushResponse { subscribed?: boolean; hasOtherProfiles?: boolean; code?: string; error?: string }

export function supportsBackgroundPush() {
  return typeof window !== "undefined" && window.isSecureContext &&
    "serviceWorker" in navigator && "PushManager" in window &&
    "Notification" in window;
}

export function decodeVapidPublicKey(value: string): ArrayBuffer {
  if (!/^[A-Za-z0-9_-]{80,100}$/.test(value)) throw new Error("Invalid push server public key.");
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index);
  if (bytes.length !== 65 || bytes[0] !== 4) throw new Error("Push server public key must be an uncompressed P-256 key.");
  return bytes.buffer;
}

export function pushPreferences(preferences: MobileAlertPreferences, timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC") {
  return {
    messages: preferences.messages,
    activities: preferences.activities,
    learning: preferences.learning,
    quietHours: preferences.quietHours,
    quietStart: preferences.quietStart,
    quietEnd: preferences.quietEnd,
    timezone,
  };
}

async function invokePush(input: Record<string, unknown>): Promise<PushResponse> {
  const { data, error } = await supabase.functions.invoke("mobile-push-subscriptions", { body: input });
  if (error) {
    const response = error.context as Response | undefined;
    let details: PushResponse = {};
    try { details = response ? await response.json() : {}; } catch { /* no JSON error body */ }
    if (response?.status === 409 && details.code === "rotate_subscription") {
      throw new Error("ROTATE_SUBSCRIPTION");
    }
    throw new Error(details.error || "Background notification service is unavailable.");
  }
  return (data ?? {}) as PushResponse;
}

export async function fetchBackgroundPushConfig(): Promise<PushConfig> {
  const { data, error } = await supabase.functions.invoke("mobile-push-subscriptions", { method: "GET" });
  if (error) return { available: false, publicKey: null };
  const config = data as Partial<PushConfig> | null;
  return { available: config?.available === true && typeof config.publicKey === "string", publicKey: config?.publicKey ?? null };
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!supportsBackgroundPush()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return registration?.pushManager.getSubscription() ?? null;
}

export async function backgroundPushStatus(profileId: string) {
  const subscription = await currentSubscription();
  if (!subscription) return false;
  const response = await invokePush({ action: "status", profileId, endpoint: subscription.endpoint });
  return response.subscribed === true;
}

export async function enableBackgroundPush(profileId: string, preferences: MobileAlertPreferences, publicKey: string) {
  if (!supportsBackgroundPush() || Notification.permission !== "granted") {
    throw new Error("Allow notifications in your browser first.");
  }
  const applicationServerKey = decodeVapidPublicKey(publicKey);
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();

  // A VAPID key rotation invalidates the old browser subscription.
  if (subscription?.options.applicationServerKey) {
    const existing = new Uint8Array(subscription.options.applicationServerKey);
    const expected = new Uint8Array(applicationServerKey);
    if (existing.length !== expected.length || existing.some((byte, index) => byte !== expected[index])) {
      await subscription.unsubscribe();
      subscription = null;
    }
  }
  if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  const json = subscription.toJSON();
  if (!json.keys?.p256dh || !json.keys.auth) throw new Error("Your browser did not provide Web Push encryption keys.");

  try {
    await invokePush({ action: "subscribe", profileId, endpoint: subscription.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth }, preferences: pushPreferences(preferences) });
  } catch (error) {
    if (error instanceof Error && error.message === "ROTATE_SUBSCRIPTION") {
      await subscription.unsubscribe();
      throw new Error("A previous account's push subscription was cleared. Tap Enable background again.");
    }
    throw error;
  }
}

export async function updateBackgroundPush(profileId: string, preferences: MobileAlertPreferences) {
  const subscription = await currentSubscription();
  if (!subscription) throw new Error("This browser is no longer subscribed.");
  try {
    await invokePush({ action: "update", profileId, endpoint: subscription.endpoint,
      preferences: pushPreferences(preferences) });
  } catch (error) {
    // A failed opt-out synchronization must never leave old server consent
    // delivering to the phone. Unsubscribe the browser as a fail-safe.
    await subscription.unsubscribe();
    throw error;
  }
}

export async function disableBackgroundPush(profileId: string) {
  const subscription = await currentSubscription();
  if (!subscription) return;
  try {
    const result = await invokePush({ action: "unsubscribe", profileId, endpoint: subscription.endpoint });
    if (!result.hasOtherProfiles) await subscription.unsubscribe();
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

/** Sign-out must also invalidate the device endpoint, not just its web session. */
export async function releaseBackgroundPushOnSignOut() {
  let subscription: PushSubscription | null = null;
  try { subscription = await currentSubscription(); } catch { /* unsupported */ }
  if (!subscription) return;
  try {
    await Promise.race([
      invokePush({ action: "signout", endpoint: subscription.endpoint }),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch { /* Unsubscribe locally even if the backend could not be reached. */ }
  try { await subscription.unsubscribe(); } catch { /* Already invalidated. */ }
}

export async function clearBrowserPushAfterAuthLoss() {
  try { await (await currentSubscription())?.unsubscribe(); } catch { /* Browser may be offline. */ }
}
