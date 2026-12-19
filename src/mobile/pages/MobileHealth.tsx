import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw, ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { listActiveAilments } from "@/lib/api/wellnessActivities";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "../components/MobilePrimitives";
import { MobileWellnessOverview } from "../components/MobileWellnessOverview";

const day = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null;

export default function MobileHealth() {
  const navigate = useNavigate();
  const { profileId, isLoading: isProfileLoading } = useActiveProfile();
  const { profile, loading, refetch } = useGameData();
  const ailments = useQuery({
    queryKey: ["mobile-active-ailments", profileId],
    enabled: Boolean(profileId),
    staleTime: 60_000,
    queryFn: () => listActiveAilments(profileId!),
  });

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Health & energy" description="Your character's vitals and anything holding them back." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh health" disabled={!profileId || ailments.isFetching} onClick={() => { void refetch(); void ailments.refetch(); }}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading ? <SkeletonCard /> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Select a character to see their health here." /></MobileSectionCard> : <>
      <MobileWellnessOverview profile={profile} profileId={profileId} loading={loading} onRecovery={() => navigate("/mobile?view=book&activity=recovery")} />
      <MobileSectionCard title="Current ailments" subtitle="Illnesses and injuries that have not cleared yet.">
        {ailments.isLoading ? <SkeletonCard /> : ailments.isError ?
          <MobileErrorState message="Ailments could not be loaded. Try again before assuming your character is well." onRetry={() => void ailments.refetch()} /> : !ailments.data?.length ?
          <EmptyState icon={<ShieldAlert className="h-6 w-6" />} title="No current ailments" message="Nothing is recorded as holding your character back right now." /> :
          <ul className="space-y-2" aria-label="Current ailments">{ailments.data.map((ailment) => {
            const blocked = (ailment.blocks_activity_types ?? []).map((type) => type.replaceAll("_", " "));
            const recovery = day(ailment.expected_recovery_at);
            return <li key={ailment.id} className="space-y-1 rounded-xl border p-3">
              <div className="flex items-start justify-between gap-2"><p className="min-w-0 flex-1 text-sm font-semibold [overflow-wrap:anywhere]">{ailment.name}</p>
                <MobileStatusBadge tone={ailment.severity >= 3 ? "danger" : ailment.severity >= 2 ? "warning" : "neutral"}>Severity {ailment.severity}</MobileStatusBadge></div>
              {ailment.description && <p className="text-xs text-muted-foreground">{ailment.description}</p>}
              {blocked.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">Blocks: {blocked.join(", ")}</p>}
              <p className="text-xs text-muted-foreground">{recovery ? `Expected to clear around ${recovery}` : "No recovery date recorded"}{ailment.treatment_required_slug ? " · needs treatment" : ""}</p>
            </li>;
          })}</ul>}
      </MobileSectionCard>
    </>}
    <p className="px-2 text-xs text-muted-foreground">Treatments, wellness providers and holidays are booked in the full desktop game.</p>
  </MobilePageShell>;
}
