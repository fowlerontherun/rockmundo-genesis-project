import { getActiveProfile } from "@/services/profileService";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import {
  checkInToFestival,
  getMyFestivalAttendance,
  getMyFestivalCheckInEligibility,
  getMyFestivalMemorabilia,
  leaveFestivalEarly,
} from "./festivalAttendanceRepository";

export const festivalPlayerAttendanceKey = ["festival-player-attendance"] as const;
export const festivalCheckInEligibilityKey = ["festival-check-in-eligibility"] as const;
export const festivalMemorabiliaKey = ["festival-memorabilia"] as const;
const festivalTicketWalletKey = ["festival-ticket-wallet"] as const;

export const useMyFestivalAttendance = (enabled = true) => {
  const { profileId } = useActiveProfile();
  return useQuery({
    queryKey: [...festivalPlayerAttendanceKey, profileId],
    queryFn: getMyFestivalAttendance,
    enabled: enabled && !!profileId,
    staleTime: 30_000,
    // Active sessions need a completion check. Other routes refresh on
    // focus, reconnect or explicit check-in and leave invalidation.
    refetchOnWindowFocus: query => query.state.data?.some(row => row.status === "attending") ? "always" : true,
    refetchOnReconnect: "always",
    refetchInterval: query => query.state.data?.some(row => row.status === "attending") ? 60_000 : false,
    refetchIntervalInBackground: false,
  });
};

export const useMyFestivalCheckInEligibility = (enabled = true) => {
  const { profileId } = useActiveProfile();
  return useQuery({
    queryKey: [...festivalCheckInEligibilityKey, profileId],
    queryFn: getMyFestivalCheckInEligibility,
    enabled: enabled && !!profileId,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
};

export const useMyFestivalMemorabilia = (enabled = true) => {
  const { profileId } = useActiveProfile();
  return useQuery({
    queryKey: [...festivalMemorabiliaKey, profileId],
    queryFn: getMyFestivalMemorabilia,
    enabled: enabled && !!profileId,
    staleTime: 30_000,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
};

function useAttendanceAction<T>(action: (id: string) => Promise<T>) {
  const { userId, profileId } = useActiveProfile();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ attendanceId }: { attendanceId: string }) => {
      if (!userId || !profileId || (await getActiveProfile(userId))?.id !== profileId) {
        throw new Error("Your character changed. Reopen festival attendance.");
      }
      return action(attendanceId);
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: festivalPlayerAttendanceKey }),
      queryClient.invalidateQueries({ queryKey: festivalCheckInEligibilityKey }),
      queryClient.invalidateQueries({ queryKey: festivalMemorabiliaKey }),
      queryClient.invalidateQueries({ queryKey: festivalTicketWalletKey }),
    ]),
  });
}

export const useCheckInToFestival = () => useAttendanceAction(checkInToFestival);
export const useLeaveFestivalEarly = () => useAttendanceAction(leaveFestivalEarly);
