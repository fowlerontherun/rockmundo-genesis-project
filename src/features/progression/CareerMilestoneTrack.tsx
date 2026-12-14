import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Gift, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

type Milestone = { level: number; ap: number; status: "claimed" | "preserved" | "claimable" | "locked" };
type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }> };
const rpc = supabase as unknown as RpcClient;
const titles = ["Bedroom Musician","Emerging Artist","Established Musician","Professional Musician","Accomplished Artist","Veteran Musician","Industry Icon","Superstar","Music Legend","Hall of Fame Legend"];

export function CareerMilestoneTrack({ userId, profileId }: { userId: string; profileId: string }) {
  const client = useQueryClient();
  const queryKey = ["career-milestones", userId, profileId];
  const milestones = useQuery({
    queryKey,
    queryFn: async () => {
      const { data, error } = await rpc.rpc("my_career_milestones", { p_profile_id: profileId });
      if (error || !Array.isArray(data)) throw new Error(error?.message || "Milestones unavailable");
      return data as Milestone[];
    },
    staleTime: 15_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const claim = useMutation({
    mutationFn: async (level: number) => {
      const { data, error } = await rpc.rpc("claim_career_milestone", { p_profile_id: profileId, p_level: level });
      if (error) throw new Error(error.message || "Could not claim milestone");
      return data as { already_claimed: boolean; ap: number; level: number };
    },
    onSuccess: async (result) => {
      toast.success(result.already_claimed ? "Milestone already claimed" : `Level ${result.level} reward: +${result.ap} AP`);
      await client.invalidateQueries();
    },
    onError: (error) => {
      toast.error(error.message);
      void client.invalidateQueries({ queryKey });
    },
  });

  return (
    <section className="space-y-2" aria-label="Career milestone rewards">
      <h3 className="font-semibold">Career milestones</h3>
      <p className="text-xs text-muted-foreground">Earn attribute points at every tenth career level. Previously attained levels are preserved without retroactive AP.</p>
      {milestones.isPending && <p role="status" className="text-sm text-muted-foreground">Loading milestones…</p>}
      {milestones.isError && <p role="alert" className="text-sm">Milestones unavailable. <button type="button" className="underline" onClick={() => void milestones.refetch()}>Retry</button></p>}
      {milestones.data?.map(m => (
        <div key={m.level} className="flex items-center gap-2 rounded-md border p-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-muted text-sm font-bold tabular-nums">{m.level}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{titles[m.level / 10 - 1]}</p>
            <p className="text-xs text-muted-foreground">+{m.ap.toLocaleString()} AP</p>
          </div>
          {m.status === "claimable" ? <Button size="sm" disabled={claim.isPending} onClick={() => claim.mutate(m.level)} aria-label={`Claim level ${m.level} reward`}><Gift className="mr-1 h-4 w-4" />{claim.isPending && claim.variables === m.level ? "Claiming…" : "Claim"}</Button>
            : <span className="flex items-center gap-1 text-xs text-muted-foreground">{m.status === "locked" ? <Lock className="h-3 w-3" /> : <Check className="h-3 w-3" />}{m.status === "preserved" ? "Preserved" : m.status === "claimed" ? "Claimed" : "Locked"}</span>}
        </div>
      ))}
    </section>
  );
}
