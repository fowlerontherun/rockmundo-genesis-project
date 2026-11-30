import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { MobileOutcomes } from "../components/MobileOutcomes";

/** Read-only outcomes from the existing character-scoped activity feed. */
export default function MobileResults() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userId, profileId } = useActiveProfile();
  const { activities, loading, refetch } = useGameData();

  return <MobileOutcomes
    userId={userId}
    profileId={profileId}
    activities={activities ?? []}
    loading={loading}
    onRefresh={async () => {
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ["mobile-day-schedule", profileId] }),
      ]);
    }}
    onBack={() => navigate("/mobile")}
  />;
}
