import { createContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";
import { useCareerLevelCelebration } from "./useCareerLevelCelebration";

export type CareerDisplay = { enabled: boolean; level: number; total_xp?: number; level_start_xp?: number; next_level_xp?: number | null };
type CareerRpc = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }> };
export const rpcClient = supabase as unknown as CareerRpc;
const titles = ["Beginner", "Bedroom Musician", "Emerging Artist", "Established Musician", "Professional Musician", "Accomplished Artist", "Veteran Musician", "Industry Icon", "Superstar", "Music Legend", "Hall of Fame Legend"];

export function useCareerDisplay() {
  const { profile, profileId, userId, error } = useActiveProfile();
  const { data, isError } = useQuery({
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
  const raw = data?.level ?? profile?.level;
  if (error) return { profileId: null, career: null };
  if (!profileId || !userId || typeof raw !== "number" || !Number.isFinite(raw) || raw < 1) return { profileId, career: null };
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
  return { profileId, career: { userId, profileId, level, title, detail, progress, total, next, isError } };
}

export type CareerSnapshot = ReturnType<typeof useCareerDisplay>["career"];
export const CareerContext = createContext<CareerSnapshot | undefined>(undefined);
