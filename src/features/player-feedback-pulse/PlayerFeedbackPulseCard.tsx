import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareHeart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { PLAYER_PULSE_CHOICES, playerPulseDismissKey, type PlayerPulseAnswer } from "./playerPulse";

interface PulseStatus {
  week_start: string;
  answer: string | null;
}

/** A private, optional weekly check-in. Never auto-opens or blocks play. */
export function PlayerFeedbackPulseCard({ userId }: { userId?: string | null }) {
  const queryClient = useQueryClient();
  const [dismissed, setDismissed] = useState(false);
  const queryKey = ["player-feedback-pulse", userId];

  const status = useQuery({
    queryKey,
    enabled: Boolean(userId),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("get_player_feedback_pulse_status");
      if (error) throw error;
      return data as PulseStatus;
    },
  });

  useEffect(() => {
    if (!userId || !status.data?.week_start) return;
    const key = playerPulseDismissKey(userId, status.data.week_start);
    try {
      setDismissed(window.localStorage.getItem(key) === "1");
    } catch {
      setDismissed(false);
    }
  }, [status.data?.week_start, userId]);

  const submit = useMutation({
    mutationFn: async (answer: PlayerPulseAnswer) => {
      const { error } = await (supabase.rpc as any)("submit_player_feedback_pulse", { p_answer: answer });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Thanks for helping improve RockMundo!");
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error: Error) => toast.error(error.message || "Could not save your feedback"),
  });

  const dismiss = () => {
    if (!userId || !status.data?.week_start) return;
    setDismissed(true);
    try {
      window.localStorage.setItem(playerPulseDismissKey(userId, status.data.week_start), "1");
    } catch {
      // Hiding for this visit still works when storage is disabled.
    }
  };

  if (!userId || !status.data || status.data.answer || dismissed || status.isError) return null;

  return (
    <Card className="border-primary/20">
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-start gap-3">
          <MessageSquareHeart className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">One quick question</p>
            <p className="text-sm text-muted-foreground">
              What would most improve RockMundo for you? One tap helps us decide what to fix next.
            </p>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="group" aria-label="What would improve RockMundo?">
          {PLAYER_PULSE_CHOICES.map(({ value, label }) => (
            <Button
              key={value}
              size="sm"
              variant="outline"
              className="h-auto min-h-9 whitespace-normal text-left"
              disabled={submit.isPending}
              onClick={() => submit.mutate(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Optional, private and once per week. No XP reward or long form required.
          </p>
          <Button size="sm" variant="ghost" disabled={submit.isPending} onClick={dismiss}>
            Not now
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
