/** Pure planning policy. No bookings, sales, or financial side effects. */
export interface IndustryPolicy {
  thresholds: ReadonlyArray<{ maxPlayers: number; multiplier: number }>;
  minimumMultiplier: number;
  weeklyTargets: { gigs: number; singles: number; tours: number; albums: number };
}
export const defaultIndustryPolicy: IndustryPolicy = {
  thresholds: [{maxPlayers:10,multiplier:1},{maxPlayers:25,multiplier:.85},{maxPlayers:50,multiplier:.65},{maxPlayers:100,multiplier:.4},{maxPlayers:250,multiplier:.2}],
  minimumMultiplier: .1,
  weeklyTargets: { gigs:160, singles:24, tours:5, albums:3 },
};
export function industryMultiplier(activeHumanPlayers: number, policy = defaultIndustryPolicy): number {
  if (!Number.isSafeInteger(activeHumanPlayers) || activeHumanPlayers < 0) throw new Error("Invalid human activity count");
  const value = policy.thresholds.find(t => activeHumanPlayers <= t.maxPlayers)?.multiplier ?? policy.minimumMultiplier;
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error("Invalid industry multiplier");
  return value;
}
export type IndustryActivity = keyof IndustryPolicy["weeklyTargets"];
export function planIndustryActivity(
  activeHumanPlayers: number,
  committed: Record<IndustryActivity, number>,
  policy = defaultIndustryPolicy,
): Record<IndustryActivity, number> {
  const multiplier = industryMultiplier(activeHumanPlayers, policy);
  const remaining = (key: IndustryActivity) => {
    const target = policy.weeklyTargets[key], existing = committed[key];
    if (![target, existing].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error("Invalid activity budget");
    return Math.max(0, Math.round(target * multiplier) - existing);
  };
  return { gigs: remaining("gigs"), singles: remaining("singles"), tours: remaining("tours"), albums: remaining("albums") };
}
