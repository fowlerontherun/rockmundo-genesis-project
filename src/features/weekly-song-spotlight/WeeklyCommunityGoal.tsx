import { useQuery } from "@tanstack/react-query";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { communityGoalIsCurrent, communityGoalKey, communityGoalReached, goalPercent, isCommunityGoal } from "./communityGoal";

export function WeeklyCommunityGoal({ userId }: { userId?: string | null }) {
  const goal = useQuery({
    queryKey: communityGoalKey(userId),
    enabled: Boolean(userId),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: false,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("get_weekly_community_goal");
      if (error) throw error;
      if (!isCommunityGoal(data)) throw new Error("Invalid weekly community goal");
      return data;
    },
  });
  if (!userId) return null;
  if (goal.isError) return <p className="text-xs text-muted-foreground" role="status">Community progress temporarily unavailable.</p>;
  if (!goal.data || !communityGoalIsCurrent(goal.data)) return <p className="text-xs text-muted-foreground" role="status">Checking this week's community progress…</p>;
  const g = goal.data;
  const reached = communityGoalReached(g);
  const end = new Date(g.ends_at + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <section className="space-y-2 rounded-md border bg-background/70 p-3" aria-label="Worldwide weekly community goal">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Make music together</p>
        <span className="text-xs text-muted-foreground">Ends {end} · 00:00 UTC</span>
      </div>
      <p className="text-xs text-muted-foreground">One worldwide goal, across all cities. Share a finished song or cheer another artist.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="flex justify-between gap-2 text-xs"><span>Different songwriters</span><span className="tabular-nums">{g.songwriters} / {g.songwriter_target}</span></p>
          <Progress value={goalPercent(g.songwriters, g.songwriter_target)} aria-label="Songwriters contributing" />
        </div>
        <div className="space-y-1">
          <p className="flex justify-between gap-2 text-xs"><span>Different supporters</span><span className="tabular-nums">{g.supporters} / {g.supporter_target}</span></p>
          <Progress value={goalPercent(g.supporters, g.supporter_target)} aria-label="Supporters contributing" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground" role="status">{reached ? "Community goal reached! Keep supporting each other." : "Every account counts once per goal."} Withdrawals and removed cheers reduce current progress. Free and optional; no XP or cash prizes.</p>
    </section>
  );
}
