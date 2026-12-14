import { Trophy } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";

type CareerDisplay = { enabled: boolean; level: number; total_xp?: number; level_start_xp?: number; next_level_xp?: number | null };
type CareerRpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }> };
const rpcClient = supabase as unknown as CareerRpc;
const titles = ["Beginner", "Bedroom Musician", "Emerging Artist", "Established Musician", "Professional Musician", "Accomplished Artist", "Veteran Musician", "Industry Icon", "Superstar", "Music Legend", "Hall of Fame Legend"];

export function CareerLevelIndicator() {
  const { profile, profileId, userId } = useActiveProfile();
  const { data } = useQuery({
    queryKey: ["career-level-display", userId, profileId],
    enabled: !!userId && !!profileId,
    queryFn: async () => {
      const { data, error } = await rpcClient.rpc("my_career_level_display", { p_profile_id: profileId });
      if (error) throw new Error(error.message || "Career progression unavailable");
      return data as CareerDisplay;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const raw = Number(data?.level ?? profile?.level);
  if (!profileId || !Number.isFinite(raw)) return null;
  const level = Math.max(1, Math.min(100, Math.trunc(raw)));
  const title = titles[Math.floor(level / 10)];
  const total = data?.total_xp;
  const start = data?.level_start_xp;
  const next = data?.next_level_xp;
  const progress = data?.enabled && level === 100 ? 100
    : data?.enabled && typeof total === "number" && typeof start === "number" && typeof next === "number" && next > start && total >= start && total < next
      ? Math.max(0, Math.min(100, (total - start) / (next - start) * 100))
      : null;
  const detail = progress === null ? `Career level ${level} of 100`
    : level === 100 ? `${title} · Career level 100 of 100`
    : `${title} · Career level ${level} of 100 · ${Math.max(0, (next ?? 0) - (total ?? 0)).toLocaleString()} XP to next level`;
  return (
    <span data-testid="career-level-indicator"
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-semibold tabular-nums"
      title={detail} aria-label={detail}>
      <Trophy className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      <span className="flex flex-col gap-0.5">
        <span>Lvl {level}/100</span>
        {progress !== null && <span role="progressbar" aria-label="Career level progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(progress)} className="h-1 w-full overflow-hidden rounded-full bg-primary/20"><span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></span>}
      </span>
    </span>
  );
}
