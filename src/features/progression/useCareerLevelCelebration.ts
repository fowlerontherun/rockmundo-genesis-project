import { useEffect } from "react";
import { toast } from "sonner";

const observed = new Map<string, number>();
const milestones: Record<number, string> = {
  10: "Bedroom Musician", 20: "Emerging Artist", 30: "Established Musician",
  40: "Professional Musician", 50: "Accomplished Artist", 60: "Veteran Musician",
  70: "Industry Icon", 80: "Superstar", 90: "Music Legend", 100: "Hall of Fame Legend",
};

export function useCareerLevelCelebration(userId: string | null | undefined, profileId: string | null | undefined, level: number | undefined) {
  useEffect(() => {
    if (!userId || !profileId || level === undefined || !Number.isInteger(level) || level < 1 || level > 100) return;
    const key = `rockmundo:career-level-seen:v1:${userId}:${profileId}`;
    let stored = 0;
    try {
      const value = Number(window.localStorage.getItem(key));
      if (Number.isInteger(value) && value >= 1 && value <= 100) stored = value;
    } catch { /* Storage may be disabled. Use in-memory tracking. */ }
    const previous = Math.max(stored, observed.get(key) ?? 0);
    if (level <= previous) return;
    observed.set(key, level);
    try { window.localStorage.setItem(key, String(level)); } catch { /* best effort */ }
    // First observation is a baseline, not a new achievement.
    if (previous === 0) return;
    const crossed = Object.keys(milestones).map(Number).filter(n => n > previous && n <= level).sort((a,b) => b-a)[0];
    if (crossed) {
      toast.success(crossed === 100 ? "Hall of Fame Legend!" : `Career milestone: ${milestones[crossed]}`, {
        description: `Your musical career has reached level ${level}/100.`,
        id: `${key}:${level}`, duration: 8000,
      });
    } else {
      toast.success(`Career level up! Level ${level}/100`, {
        description: "Your musical experience is growing.",
        id: `${key}:${level}`, duration: 5000,
      });
    }
  }, [userId, profileId, level]);
}
