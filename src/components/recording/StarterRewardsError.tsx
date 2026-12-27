import { Button } from "@/components/ui/button";
import type { useFirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";

type Rewards = ReturnType<typeof useFirstSongStarterRewards>["rewards"];

export function StarterRewardsError({ rewards }: { rewards: Rewards }) {
  return (
    <div role="alert" className="space-y-2 rounded-md border p-3 text-sm">
      <p>We couldn't check your rehearsal drink or free recording pass. Retry before booking a paid session.</p>
      <Button type="button" size="sm" variant="outline" disabled={rewards.isFetching}
        onClick={() => void rewards.refetch()}>
        Retry starter rewards
      </Button>
    </div>
  );
}
