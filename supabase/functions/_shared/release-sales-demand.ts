/**
 * One audience can buy a release in several territories and formats, but must
 * not be counted as a new audience for every format/territory combination.
 * All figures here are daily units, never money or lifetime sales.
 */

const bounded = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;

export type ReleaseAudienceFactors = {
  globalFans: number;
  quality: number;
  fame: number;
  hype: number;
  paidMarketing: number;
  prReach: number;
  gameDaysSinceRelease: number;
  seasonalMultiplier?: number;
  fanSentiment?: number;
};

export function calculateDailyReleaseAudienceBudget(factors: ReleaseAudienceFactors): number {
  const fans = Math.floor(bounded(factors.globalFans, 0, 100_000_000));
  const quality = bounded(factors.quality, 0, 100);
  const paid = bounded(factors.paidMarketing, 0, 100) / 100;
  const earned = bounded(factors.prReach, 0, 100) / 100;
  const hype = bounded(factors.hype, 0, 1000) / 1000;
  const age = bounded(factors.gameDaysSinceRelease, 0, 100_000);

  // Sales remain possible long after a release, but old albums cannot retain
  // their launch-week conversion rate indefinitely.
  const ageFactor = age <= 7 ? 1.35 : age <= 14 ? 1.10
    : age <= 30 ? 1 : age <= 60 ? 0.65 : age <= 90 ? 0.45
    : age <= 180 ? 0.30 : age <= 360 ? 0.16 : 0.06;
  const qualityFactor = 0.55 + quality * 0.009;
  const fameFactor = 0.75 + Math.min(0.45, Math.log10(1 + bounded(factors.fame, 0, 1e9)) * 0.075);
  const hypeFactor = 1 + hype * 0.55;
  const paidFactor = 1 + paid * 0.80;
  const prFactor = 1 + earned * 0.30;
  const seasonalFactor = bounded(factors.seasonalMultiplier ?? 1, 0.8, 1.25);
  const sentimentFactor = 1 + bounded(factors.fanSentiment ?? 0, -100, 100) / 500;

  // Even the best-funded campaign cannot convert the entire fanbase each day.
  const fanConversionRate = Math.min(
    0.018,
    0.003 * qualityFactor * fameFactor * hypeFactor * paidFactor * prFactor
      * ageFactor * seasonalFactor * sentimentFactor,
  );
  const fanPurchases = fans * fanConversionRate;

  // Discovery supports zero-fan/new acts and exceptional small releases. The
  // cap models finite new-listener reach, not another copy of existing fans.
  const breakout = Math.pow(Math.max(0, (quality - 78) / 22), 2);
  const discoveryPotential = (4 + Math.sqrt(fans) * 0.30)
    * (0.5 + quality / 100)
    * (1 + breakout * 5)
    * (1 + paid * 1.8 + earned * 0.35)
    * hypeFactor * ageFactor * seasonalFactor * sentimentFactor;
  const discoveryCeiling = 100 + fans * 0.012 + Math.sqrt(fans) * 1.5;
  const discoveryPurchases = Math.min(discoveryCeiling, discoveryPotential);

  return Math.max(0, Math.ceil(fanPurchases + discoveryPurchases));
}

export type DemandCell = {
  key: string;
  requestedUnits: number;
  weight: number;
};

/** Weighted, capped water-filling; every allocation is an integer and sums to
 * at most the one shared release budget. Stable keys break equal-weight ties.
 */
export function allocateReleaseDailyDemand(budget: number, cells: readonly DemandCell[]): Map<string, number> {
  const rows = cells.map((cell) => ({
    key: cell.key,
    requested: Math.floor(bounded(cell.requestedUnits, 0, 100_000_000)),
    weight: bounded(cell.weight, 0.001, 1_000),
    assigned: 0,
  })).sort((a, b) => a.key.localeCompare(b.key));

  if (new Set(rows.map((row) => row.key)).size !== rows.length) {
    throw new Error("Duplicate release demand cell key");
  }
  const totalRequested = rows.reduce((sum, row) => sum + row.requested, 0);
  let remaining = Math.min(Math.floor(bounded(budget, 0, 100_000_000)), totalRequested);

  while (remaining > 0) {
    const active = rows.filter((row) => row.assigned < row.requested);
    if (!active.length) break;
    const totalWeight = active.reduce((sum, row) => sum + row.weight, 0);
    const shares = active.map((row) => ({
      row,
      ideal: remaining * row.weight / totalWeight,
    }));
    let distributed = 0;
    for (const { row, ideal } of shares) {
      const addition = Math.min(row.requested - row.assigned, Math.floor(ideal));
      row.assigned += addition;
      distributed += addition;
    }
    remaining -= distributed;
    if (remaining === 0) break;
    if (distributed === 0) {
      // Largest remainder, stable by key, so no first-territory bias.
      shares.sort((a, b) => (b.ideal - Math.floor(b.ideal)) - (a.ideal - Math.floor(a.ideal))
        || a.row.key.localeCompare(b.row.key));
      for (const { row } of shares) {
        if (remaining === 0) break;
        if (row.assigned < row.requested) {
          row.assigned += 1;
          remaining -= 1;
        }
      }
    }
  }
  return new Map(rows.map((row) => [row.key, row.assigned]));
}

/** The existing stock RPC adds up to 50% paid-marketing lift *inside* the
 * inventory transaction. Convert our capped organic quota into its input so
 * actual stock sales, including a bounded backlog draw, never exceed quota.
 */
export function planPhysicalInventoryClaim(args: {
  allocatedUnits: number;
  rawOrganicDemand: number;
  existingBacklog: number;
  paidMarketing: number;
}): { organicInput: number; backlogRequest: number; maximumActualUnits: number } {
  const allocated = Math.floor(bounded(args.allocatedUnits, 0, 100_000_000));
  const organic = Math.floor(bounded(args.rawOrganicDemand, 0, 100_000_000));
  const backlog = Math.floor(bounded(args.existingBacklog, 0, 100_000_000));
  const multiplier = 1 + bounded(args.paidMarketing, 0, 100) / 200;
  const backlogReserve = Math.min(backlog, Math.floor(allocated * 0.25), Math.ceil(organic * 0.75));
  const organicAllowance = Math.min(organic, allocated - backlogReserve);
  const organicInput = Math.floor(organicAllowance / multiplier);
  const organicAfterRpcLift = Math.round(organicInput * multiplier);
  const backlogRequest = Math.min(backlogReserve, allocated - organicAfterRpcLift);
  return { organicInput, backlogRequest, maximumActualUnits: allocated };
}
