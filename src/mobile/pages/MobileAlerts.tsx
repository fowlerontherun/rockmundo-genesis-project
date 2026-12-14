import { useEffect, useState } from "react";
import { ArrowLeft, Bell, BellOff, CheckCircle2, Smartphone } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { MobilePageShell, MobileSectionCard, MobileSectionHeader } from "../components/MobilePrimitives";
import { showCompanionNotification, type MobileAlertPreferences } from "../alerts/mobileAlerts";
import { backgroundPushStatus, disableBackgroundPush, enableBackgroundPush,
  fetchBackgroundPushConfig, supportsBackgroundPush, updateBackgroundPush } from "../alerts/mobilePush";
import { useMobileAlertPreferences } from "../alerts/useMobileAlertPreferences";

const preferencesLabels: { key: "messages" | "activities" | "learning"; label: string; detail: string }[] = [
  { key: "messages", label: "Direct messages", detail: "A discreet alert when a friend messages you." },
  { key: "activities", label: "Upcoming activities", detail: "One reminder in the 15 minutes before an activity starts." },
  { key: "learning", label: "Course completions", detail: "Hear when a university course finishes." },
];

export default function MobileAlerts() {
  const navigate = useNavigate();
  const { scope, preferences, update } = useMobileAlertPreferences();
  const { profileId } = useActiveProfile();
  const [busy, setBusy] = useState(false);
  const [pushState, setPushState] = useState<"loading" | "unavailable" | "ready">("loading");
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const supported = typeof window !== "undefined" && window.isSecureContext &&
    "Notification" in window && "serviceWorker" in navigator;
  const permission = supported ? Notification.permission : "unsupported";

  useEffect(() => {
    let cancelled = false;
    setPushState("loading");
    setBackgroundEnabled(false);
    if (!profileId || !supportsBackgroundPush()) {
      setPushState("unavailable");
      return;
    }
    void (async () => {
      const config = await fetchBackgroundPushConfig();
      if (cancelled) return;
      setPublicKey(config.publicKey);
      setPushState(config.available ? "ready" : "unavailable");
      try {
        const active = await backgroundPushStatus(profileId);
        if (!cancelled) setBackgroundEnabled(active);
      } catch {
        if (!cancelled) setPushState("unavailable");
      }
    })();
    return () => { cancelled = true; };
  }, [profileId]);

  const enable = async () => {
    if (!supported || !scope || busy) return;
    setBusy(true);
    try {
      // Called only from the user's button press, never on mount or a background effect.
      const decision = permission === "granted" ? "granted" : await Notification.requestPermission();
      if (decision !== "granted") {
        toast.info("Notification permission was not granted. You can change it in browser settings.");
        return;
      }
      update({ enabled: true });
      toast.success("Companion alerts enabled for this character on this device.");
    } catch {
      toast.error("Your browser could not enable notifications.");
    } finally {
      setBusy(false);
    }
  };

  const change = async <K extends keyof MobileAlertPreferences>(key: K, value: MobileAlertPreferences[K]) => {
    if (busy) return;
    const next = { ...preferences, [key]: value };
    update({ [key]: value });
    if (!backgroundEnabled || !profileId) return;
    setBusy(true);
    try {
      await updateBackgroundPush(profileId, next);
    } catch {
      setBackgroundEnabled(false);
      toast.error("Could not sync your background preferences. Background alerts were stopped on this device for safety.");
    } finally { setBusy(false); }
  };

  const turnOff = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (backgroundEnabled && profileId) await disableBackgroundPush(profileId);
      setBackgroundEnabled(false);
    } catch {
      setBackgroundEnabled(false);
      toast.error("Could not reach background notification settings. This browser's push subscription was removed.");
    } finally {
      update({ enabled: false });
      setBusy(false);
    }
  };

  const toggleBackground = async () => {
    if (!profileId || busy || (!backgroundEnabled && !publicKey)) return;
    setBusy(true);
    try {
      if (backgroundEnabled) {
        await disableBackgroundPush(profileId);
        setBackgroundEnabled(false);
        toast.success("Background notifications turned off for this character.");
      } else {
        await enableBackgroundPush(profileId, preferences, publicKey);
        setBackgroundEnabled(true);
        toast.success("Background notifications enabled for this character on this device.");
      }
    } catch (error) {
      if (backgroundEnabled) setBackgroundEnabled(false);
      toast.error(error instanceof Error ? error.message : "Could not change background notifications.");
    } finally { setBusy(false); }
  };

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to schedule" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <MobileSectionHeader eyebrow="Mobile Companion" title="Notifications" description="Only the updates you choose, for your current character." />
    </div>

    <MobileSectionCard title="On-device alerts" subtitle="Optional reminders for the lightweight companion.">
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-xl bg-muted/40 p-3">
          {preferences.enabled && permission === "granted" ? <Bell className="mt-0.5 h-5 w-5 text-primary" /> : <BellOff className="mt-0.5 h-5 w-5 text-muted-foreground" />}
          <div className="min-w-0"><p className="text-sm font-semibold">{preferences.enabled && permission === "granted" ? "Alerts are on" : "Alerts are off"}</p>
            <p className="text-xs text-muted-foreground">{!supported ? "This browser or connection does not support notifications." : permission === "denied" ? "Blocked by browser settings. Allow notifications for RockMundo to enable alerts." : "These alerts work while the companion is visible and connected. Enable background delivery separately below for alerts when the app is hidden or closed."}</p>
          </div>
        </div>
        {!preferences.enabled || permission !== "granted" ? <Button className="min-h-11 w-full" disabled={!supported || !scope || busy || permission === "denied"} onClick={() => void enable()}><Bell className="mr-2 h-4 w-4" />{busy ? "Enabling…" : "Enable notifications"}</Button>
          : <div className="space-y-2"><Button variant="outline" className="min-h-11 w-full" disabled={busy} onClick={() => void turnOff()}><BellOff className="mr-2 h-4 w-4" />Turn off alerts on this device</Button>
            <Button variant="ghost" className="min-h-11 w-full" onClick={async () => {
              const shown = await showCompanionNotification("RockMundo test alert", "Notifications are working while your companion is open.", "/mobile/alerts", "rockmundo-test");
              if (!shown) toast.error("No alert appeared. Check your browser and notification settings.");
            }}><CheckCircle2 className="mr-2 h-4 w-4" />Send a test alert</Button></div>}
      </div>
    </MobileSectionCard>

    <MobileSectionCard title="When the app is closed" subtitle="An extra opt-in for background reminders on this phone.">
      <div className="flex items-start gap-3 rounded-xl bg-muted/40 p-3">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="space-y-1">
          <p className="text-sm font-semibold">{backgroundEnabled ? "Background alerts are on" : "Background alerts are off"}</p>
          <p className="text-xs text-muted-foreground">{pushState === "loading" ? "Checking whether background delivery is available…" :
            pushState === "unavailable" ? "Background delivery isn't available on this browser or server yet. On iPhone, install RockMundo to your Home Screen first." :
              !backgroundEnabled && (!preferences.enabled || permission !== "granted") ? "Enable on-device notifications above before opting into background alerts." :
                "Generic message, activity and course alerts can arrive while RockMundo is closed. No message contents are sent in a push alert."}</p>
        </div>
      </div>
      {(backgroundEnabled || (pushState === "ready" && preferences.enabled && permission === "granted")) && <Button
        variant={backgroundEnabled ? "outline" : "default"} className="min-h-11 w-full" disabled={busy}
        onClick={() => void toggleBackground()}>{backgroundEnabled ? "Turn off background notifications" : "Enable background notifications"}</Button>}
    </MobileSectionCard>

    <MobileSectionCard title="What should notify me?" subtitle="Changes are saved on this device for the active character.">
      <div className="space-y-2">
        {preferencesLabels.map((item) => <label key={item.key} className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2">
          <span className="min-w-0"><span className="block text-sm font-semibold">{item.label}</span><span className="block text-xs text-muted-foreground">{item.detail}</span></span>
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-primary" disabled={busy} checked={preferences[item.key]} onChange={(event) => void change(item.key, event.target.checked)} aria-label={item.label} />
        </label>)}
      </div>
    </MobileSectionCard>

    <MobileSectionCard title="Quiet hours" subtitle="Uses the local time on this device. Alerts during quiet hours are skipped, not delivered later.">
      <label className="flex min-h-11 items-center justify-between gap-2 text-sm font-medium">Pause during quiet hours
        <input type="checkbox" className="h-5 w-5 accent-primary" disabled={busy} checked={preferences.quietHours} onChange={(event) => void change("quietHours", event.target.checked)} />
      </label>
      {preferences.quietHours && <div className="grid grid-cols-2 gap-3 pt-2">
        <label className="space-y-1 text-xs font-medium">From<input className="min-h-11 w-full rounded-xl border bg-background px-2 text-sm" type="time" disabled={busy} value={preferences.quietStart} onChange={(event) => void change("quietStart", event.target.value)} /></label>
        <label className="space-y-1 text-xs font-medium">Until<input className="min-h-11 w-full rounded-xl border bg-background px-2 text-sm" type="time" disabled={busy} value={preferences.quietEnd} onChange={(event) => void change("quietEnd", event.target.value)} /></label>
      </div>}
    </MobileSectionCard>
    <p className="px-2 text-xs text-muted-foreground">Notification permission is controlled by your browser. Disabling alerts here stops RockMundo companion alerts on this device without changing other devices or your in-game inbox.</p>
  </MobilePageShell>;
}
