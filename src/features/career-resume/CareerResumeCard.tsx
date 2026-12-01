import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { chooseResumeAction, resumeDismissKey, type ReturnContext, type ResumeSnapshot } from "./resumeAction";

function isDismissed(key: string) {
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}

/** An optional resume prompt, not a login gate or a source of gameplay authority. */
export function CareerResumeCard({ userId, profileId }: { userId?: string; profileId?: string }) {
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const utcDay = new Date().toISOString().slice(0, 10);
  const context = useQuery({
    queryKey: ["career-resume-context", userId, utcDay],
    enabled: Boolean(userId && profileId),
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<ReturnContext> => {
      const { data, error } = await (supabase.rpc as any)("get_player_return_context");
      if (error) throw error;
      return data as ReturnContext;
    },
  });
  const key = userId && context.data?.today ? resumeDismissKey(userId, context.data.today) : null;
  const eligible = Boolean(userId && profileId && key && context.data?.today === utcDay
    && !context.isError && (context.data?.kind === "returning" || context.data?.kind === "established")
    && dismissedKey !== key && !isDismissed(key));
  const snapshot = useQuery({
    queryKey: ["career-resume-snapshot", userId, profileId, utcDay],
    enabled: eligible,
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<ResumeSnapshot> => {
      const now = new Date();
      const client = supabase as any;
      const [activity, project, song] = await Promise.all([
        client.from("player_scheduled_activities").select("title,scheduled_start")
          .eq("profile_id", profileId).eq("status", "scheduled")
          .gte("scheduled_start", now.toISOString()).order("scheduled_start").limit(1).maybeSingle(),
        client.from("songwriting_projects").select("title,status")
          .eq("user_id", userId).eq("profile_id", profileId).in("status", ["draft", "writing", "completed"])
          .order("updated_at", { ascending: false }).limit(1).maybeSingle(),
        client.from("songs").select("title").eq("user_id", userId).eq("profile_id", profileId)
          .eq("status", "draft").or("archived.is.null,archived.eq.false")
          .order("updated_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const failed = [activity, project, song].find(result => result.error);
      if (failed?.error) throw failed.error;
      return { upcoming: activity.data, project: project.data, draftSong: song.data };
    },
  });
  if (!eligible || !key || snapshot.isError || !snapshot.data) return null;
  const action = chooseResumeAction(snapshot.data);
  const dismiss = () => {
    setDismissedKey(key);
    try { localStorage.setItem(key, "1"); } catch { /* session dismissal still works */ }
  };
  return (
    <Card className="border-primary/30">
      <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Compass className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold">{context.data?.kind === "returning" ? "Welcome back to RockMundo" : "Pick up your music career"}</p>
            <p className="text-sm text-muted-foreground">{action.title}: {action.detail}</p>
            <Link to="/version-history" className="text-xs text-primary underline">See recent game updates</Link>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild size="sm"><Link to={action.href}>{action.cta}</Link></Button>
          <Button size="sm" variant="ghost" onClick={dismiss}>Not now</Button>
        </div>
      </CardContent>
    </Card>
  );
}
