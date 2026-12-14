import { Trophy } from "lucide-react";
import { useGameData } from "@/hooks/useGameData";

export function CareerLevelIndicator() {
  const { profile } = useGameData();
  if (!profile || profile.level == null) return null;
  const raw = Number(profile.level);
  if (!Number.isFinite(raw)) return null;
  const level = Math.max(1, Math.min(100, Math.trunc(raw)));
  return (
    <span data-testid="career-level-indicator"
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-semibold tabular-nums"
      title={`Career level ${level} of 100`}
      aria-label={`Career level ${level} of 100`}>
      <Trophy className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      <span>Lvl {level}/100</span>
    </span>
  );
}
