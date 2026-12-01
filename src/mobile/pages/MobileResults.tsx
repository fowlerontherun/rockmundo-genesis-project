import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { MobileOutcomes } from "../components/MobileOutcomes";
import { MobileWeeklySummary } from "../weekly/MobileWeeklySummary";

/** Read-only outcomes from the existing character-scoped activity feed. */
export default function MobileResults() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userId, profileId } = useActiveProfile();
  const { profile, activities, loading, refetch } = useGameData();
  const ready = !!profileId && profile?.id === profileId && !loading;

  return <div className="space-y-4">
    {userId && profileId && <MobileWeeklySummary key={`${userId}:${profileId}`} userId={userId} profileId={profileId} />}
    <MobileOutcomes
    userId={userId}
    profileId={profileId}
    activities={ready ? activities ?? [] : []}
    loading={!!profileId && !ready}
    onRefresh={async () => {
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ["mobile-day-schedule", profileId] }),
      ]);
    }}
    onBack={() => navigate("/mobile")}
    />
  </div>;
}
