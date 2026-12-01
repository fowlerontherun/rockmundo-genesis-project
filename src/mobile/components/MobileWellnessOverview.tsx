import { Battery, HeartPulse, Smile, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getWellnessState, isWellnessStatUnlocked } from "@/lib/wellnessSystem";
import { MobileSectionCard, MobileLoadingSkeleton } from "./MobilePrimitives";

type WellnessProfile = {
  id?: string | null;
  health?: unknown;
  energy?: unknown;
  mood?: unknown;
  stress?: unknown;
  fame?: unknown;
};

export function recordedVital(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

export function MobileWellnessOverview({ profile, profileId, loading, onRecovery }: {
  profile: WellnessProfile | null | undefined;
  profileId: string | null | undefined;
  loading: boolean;
  onRecovery: () => void;
}) {
  if (!profileId) return null;
  const ready = !loading && profile?.id === profileId;
  const fame = typeof profile?.fame === "number" && Number.isFinite(profile.fame) ? profile.fame : 0;
  const stats = [
    { label: "Health", value: recordedVital(profile?.health), icon: HeartPulse, invert: false },
    { label: "Energy", value: recordedVital(profile?.energy), icon: Battery, invert: false },
    { label: "Mood", value: recordedVital(profile?.mood), icon: Smile, invert: false },
    ...(isWellnessStatUnlocked("stress", fame) ? [{ label: "Stress", value: recordedVital(profile?.stress), icon: Activity, invert: true }] : []),
  ];

  return <MobileSectionCard title="Character wellness" subtitle="Your last loaded game vitals.">
    {!ready ? <MobileLoadingSkeleton cards={1} /> : <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {stats.map(({ label, value, icon: Icon, invert }) => {
          const state = value === null ? null : getWellnessState(invert ? 100 - value : value);
          const concerning = state === "Critical" || state === "Struggling";
          return <div key={label} className="min-w-0 space-y-1 rounded-xl border bg-muted/20 p-3">
            <p className="flex items-center gap-1 text-xs font-semibold"><Icon aria-hidden="true" className="h-4 w-4 text-primary" />{label}</p>
            <p className="text-lg font-bold tabular-nums">{value === null ? "Unavailable" : `${value}/100`}</p>
            {value !== null && <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${concerning ? "bg-amber-500" : "bg-primary"}`} style={{ width: `${value}%` }} />
            </div>}
            {state && <p className={`text-xs ${concerning ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>{state}{invert ? " (lower is better)" : ""}</p>}
          </div>;
        })}
      </div>
      <p className="text-xs text-muted-foreground">These values are not an activity eligibility check. Conditions, cooldowns and scheduling rules still apply.</p>
      <Button variant="outline" className="min-h-11 w-full" onClick={onRecovery}><HeartPulse className="mr-2 h-4 w-4" />Plan recovery time</Button>
      <p className="text-xs text-muted-foreground">Booking blocks time on your schedule; it does not immediately restore stats. Use desktop for treatments and full wellness management.</p>
    </div>}
  </MobileSectionCard>;
}
