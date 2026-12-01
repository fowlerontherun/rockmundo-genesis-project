import { useState } from "react";
import { Copy, Share2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAchievements } from "@/hooks/useAchievements";
import { ROCKMUNDO_PUBLIC_ORIGIN, copyText, nativeShare } from "@/features/shareable-moments/share";
import { MobileErrorState, MobileLoadingSkeleton, MobileSectionCard } from "../components/MobilePrimitives";

type Props = { profileId: string };

/** Only confirmed, visible unlocks are eligible. No account identifiers, progress,
 * rewards, character names or private activity-feed messages enter the share. */
export function MobileAchievementShare({ profileId }: Props) {
  const { playerAchievements, isLoadingPlayer, isPlayerError, refetchPlayerAchievements } = useAchievements(profileId);
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const earned = playerAchievements
    .filter((row) => row.unlocked_at && Number.isFinite(Date.parse(row.unlocked_at)) &&
      row.achievement?.name?.trim() && !row.achievement.is_hidden)
    .sort((a, b) => Date.parse(b.unlocked_at) - Date.parse(a.unlocked_at));
  const seen = new Set<string>();
  const unique = earned.filter((row) => {
    if (seen.has(row.achievement_id)) return false;
    seen.add(row.achievement_id);
    return true;
  }).slice(0, 12);
  const selected = unique.find((row) => row.achievement_id === selectedId) ?? unique[0];
  const name = selected?.achievement?.name?.trim();
  const message = name ? `I unlocked “${name}” in RockMundo, the music career game!` : "";
  const preview = message ? `${message}\n${ROCKMUNDO_PUBLIC_ORIGIN}` : "";
  const share = async () => {
    if (!name || busy || isPlayerError || isLoadingPlayer) return;
    setBusy(true);
    try {
      const result = await nativeShare({ title: "RockMundo achievement unlocked", text: message, url: ROCKMUNDO_PUBLIC_ORIGIN });
      if (result === "unsupported") toast.info("Sharing isn't supported here. Use Copy achievement instead.");
    } catch {
      toast.error("Couldn't open sharing. Try copying the achievement.");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!preview || busy || isPlayerError || isLoadingPlayer) return;
    setBusy(true);
    try {
      if (await copyText(preview)) toast.success("Achievement copied");
      else toast.error("Copy isn't available. Select the preview text instead.");
    } catch {
      toast.error("Copy isn't available. Select the preview text instead.");
    } finally {
      setBusy(false);
    }
  };

  return <MobileSectionCard title="Celebrate an achievement" subtitle="Share a recent earned milestone. Nothing is posted until you choose a destination.">
    {isLoadingPlayer ? <MobileLoadingSkeleton cards={1} /> : isPlayerError ?
      <MobileErrorState message="Achievements could not be loaded." onRetry={() => void refetchPlayerAchievements()} /> :
      !selected || !name ? <p className="text-sm text-muted-foreground">No shareable achievements yet. Earn visible achievements to celebrate them here.</p> : (
        <div className="space-y-3">
          <label className="block space-y-1 text-sm font-medium">
            Choose a recent achievement
            <select className="min-h-11 w-full rounded-xl border bg-background px-3 text-sm" disabled={busy}
              value={selected.achievement_id} onChange={(event) => setSelectedId(event.target.value)}>
              {unique.map((row) => <option key={row.achievement_id} value={row.achievement_id}>{row.achievement?.name}</option>)}
            </select>
          </label>
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-center">
            <Trophy aria-hidden="true" className="mx-auto mb-2 h-8 w-8 text-primary" />
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Achievement unlocked</p>
            <p className="break-words text-lg font-bold">{name}</p>
            <p className="mt-1 text-xs text-muted-foreground">RockMundo · Music career game</p>
          </div>
          <label className="block space-y-1 text-sm font-medium">
            Message preview
            <textarea readOnly value={preview} rows={4} className="w-full resize-y rounded-xl border bg-muted/30 p-3 text-sm" />
          </label>
          <Button className="min-h-11 w-full" disabled={busy} onClick={() => void share()}>
            <Share2 className="mr-2 h-4 w-4" />Share achievement
          </Button>
          <Button variant="outline" className="min-h-11 w-full" disabled={busy} onClick={() => void copy()}>
            <Copy className="mr-2 h-4 w-4" />Copy achievement
          </Button>
          <p className="text-xs text-muted-foreground">Only the achievement name and public game link are shared. Private stats and secret achievements are excluded.</p>
        </div>
      )}
  </MobileSectionCard>;
}
