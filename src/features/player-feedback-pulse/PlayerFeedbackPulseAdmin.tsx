import { useQuery } from "@tanstack/react-query";
import { MessageSquareHeart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { playerPulseLabel } from "./playerPulse";

interface PulseStats {
  week_start: string;
  this_week: number;
  last_eight_weeks: number;
  by_reason: Array<{ answer: string; count: number }>;
  by_week: Array<{ week_start: string; count: number }>;
}

/** Aggregate feedback only; no player identity or individual answers. */
export function PlayerFeedbackPulseAdmin() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin-player-feedback-pulse"],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("admin_get_player_feedback_pulse_stats");
      if (error) throw error;
      return data as PulseStats;
    },
  });
  const maximum = Math.max(1, ...(data?.by_reason.map((item) => item.count) ?? []));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquareHeart className="h-4 w-4 text-primary" />
          Weekly one-tap feedback
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isPending && <p className="text-sm text-muted-foreground">Loading feedback…</p>}
        {isError && <p className="text-sm text-destructive">Could not load the weekly feedback summary.</p>}
        {data && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border p-3">
                <p className="text-2xl font-semibold">{data.this_week}</p>
                <p className="text-xs text-muted-foreground">Responses this week</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-2xl font-semibold">{data.last_eight_weeks}</p>
                <p className="text-xs text-muted-foreground">Responses in 8 weeks</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              One response per player per UTC week. Counts are anonymous aggregates, not unique player totals across weeks.
            </p>
            {data.by_reason.length ? (
              <div className="space-y-3" aria-label="Feedback priorities">
                {data.by_reason.map(({ answer, count }) => (
                  <div key={answer} className="space-y-1">
                    <div className="flex justify-between gap-3 text-sm">
                      <span>{playerPulseLabel(answer)}</span>
                      <span className="font-medium tabular-nums">{count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded bg-muted">
                      <div className="h-full rounded bg-primary" style={{ width: `${100 * count / maximum}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No pulse responses yet.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
