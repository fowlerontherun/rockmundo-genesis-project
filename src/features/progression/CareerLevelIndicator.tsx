import { CareerMilestoneTrack } from "./CareerMilestoneTrack";
import { useCareerLevelCelebration } from "./useCareerLevelCelebration";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Trophy } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";

type CareerDisplay = { enabled: boolean; level: number; total_xp?: number; level_start_xp?: number; next_level_xp?: number | null };
type CareerDashboard = CareerDisplay & { baseline_xp: number; activity_totals: { source_type: string; xp: number; event_count: number }[]; recent_rewards: { source_type: string; source_id: string; xp: number; earned_at: string }[] };
const activityLabel = (source: string) => source.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
type CareerRpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }> };
const rpcClient = supabase as unknown as CareerRpc;
const titles = ["Beginner", "Bedroom Musician", "Emerging Artist", "Established Musician", "Professional Musician", "Accomplished Artist", "Veteran Musician", "Industry Icon", "Superstar", "Music Legend", "Hall of Fame Legend"];

export function CareerLevelIndicator() {
  const { profile, profileId, userId } = useActiveProfile();
  const [open, setOpen] = useState(false);
  const dashboard = useQuery({
    queryKey: ["career-dashboard", userId, profileId],
    enabled: open && !!userId && !!profileId,
    queryFn: async () => {
      const { data, error } = await rpcClient.rpc("my_career_dashboard", { p_profile_id: profileId });
      if (error) throw new Error(error.message || "Career dashboard unavailable");
      return data as CareerDashboard;
    },
    staleTime: 15_000,
    refetchInterval: open ? 60_000 : false,
    retry: false,
  });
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
  useCareerLevelCelebration(userId, profileId, data?.enabled === true ? data.level : undefined);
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
    <button type="button" data-testid="career-level-indicator"
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-semibold tabular-nums"
      title={detail} aria-label={detail}>
      <Trophy className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      <span className="flex flex-col gap-0.5">
        <span>Lvl {level}/100</span>
        {progress !== null && <span role="progressbar" aria-label="Career level progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(progress)} className="h-1 w-full overflow-hidden rounded-full bg-primary/20"><span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></span>}
      </span>
    </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Musical career · Level {level}/100</DialogTitle>
          <DialogDescription>{title}. Your musical experience and achievements.</DialogDescription>
        </DialogHeader>
        {dashboard.isPending && <p role="status" className="text-sm text-muted-foreground">Loading career history…</p>}
        {dashboard.isError && <div role="alert" className="text-sm">Career history is unavailable. <button type="button" className="underline" onClick={() => void dashboard.refetch()}>Retry</button></div>}
        {dashboard.data && (
          <div className="space-y-4">
            {!dashboard.data.enabled && <p className="text-sm text-muted-foreground">Career XP is being recorded. The new level calculation is not active yet.</p>}
            <div className="rounded-md border p-3 space-y-2">
              <div className="flex justify-between text-sm"><span>Preserved experience</span><strong>{dashboard.data.baseline_xp.toLocaleString()} XP</strong></div>
              <div className="flex justify-between text-sm"><span>Activity experience</span><strong>{dashboard.data.activity_totals.reduce((sum, item) => sum + item.xp, 0).toLocaleString()} XP</strong></div>
              {dashboard.data.enabled && <div className="flex justify-between text-sm"><span>Lifetime career XP</span><strong>{(dashboard.data.total_xp ?? 0).toLocaleString()} XP</strong></div>}
              {progress !== null && <div className="text-sm">{detail}</div>}
            </div>
            <section className="space-y-2">
              <h3 className="font-semibold">Experience by activity</h3>
              {dashboard.data.activity_totals.length === 0 && <p className="text-sm text-muted-foreground">Complete musical activities to earn career XP.</p>}
              {dashboard.data.activity_totals.map(item => <div key={item.source_type} className="flex justify-between gap-2 text-sm"><span>{activityLabel(item.source_type)} <span className="text-muted-foreground">({item.event_count})</span></span><strong>+{item.xp.toLocaleString()} XP</strong></div>)}
            </section>
            {open && userId && profileId && <CareerMilestoneTrack key={profileId} userId={userId} profileId={profileId} />}
            <section className="space-y-2">
              <h3 className="font-semibold">Recent rewards</h3>
              {dashboard.data.recent_rewards.length === 0 && <p className="text-sm text-muted-foreground">No career rewards recorded yet.</p>}
              {dashboard.data.recent_rewards.map(item => <div key={item.source_type + ":" + item.source_id} className="flex justify-between gap-2 border-b pb-2 text-sm"><div>{activityLabel(item.source_type)}<p className="text-xs text-muted-foreground">{new Date(item.earned_at).toLocaleString()}</p></div><strong className="shrink-0 text-primary">+{item.xp.toLocaleString()} XP</strong></div>)}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
