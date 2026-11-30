import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  allocateReleaseDailyDemand,
  calculateDailyReleaseAudienceBudget,
  planPhysicalInventoryClaim,
  type ReleaseAudienceFactors,
} from "../../supabase/functions/_shared/release-sales-demand";
import { calculateSaleDeductions } from "../../supabase/functions/_shared/release-finance";

const base: ReleaseAudienceFactors = {
  globalFans: 0, quality: 65, fame: 0, hype: 0,
  paidMarketing: 0, prReach: 0, gameDaysSinceRelease: 4,
};

const campaign: ReleaseAudienceFactors = {
  ...base, quality: 100, fame: 1_000_000, hype: 1_000,
  paidMarketing: 100, prReach: 100,
};

describe("a shared daily release audience budget", () => {
  it.each([
    [0, 100],
    [100, 150],
    [100_000, 5_000],
    [1_000_000, 40_000],
  ])("caps extreme fame/hype/campaign demand with %i global fans", (fans, ceiling) => {
    const daily = calculateDailyReleaseAudienceBudget({ ...campaign, globalFans: fans });
    expect(daily).toBeGreaterThan(0);
    expect(daily).toBeLessThanOrEqual(ceiling);
  });

  it("allows high-quality small acts to break out without printing infinite units", () => {
    const ordinary = calculateDailyReleaseAudienceBudget({ ...base, globalFans: 100 });
    const breakout = calculateDailyReleaseAudienceBudget({ ...campaign, globalFans: 100 });
    expect(ordinary).toBeGreaterThan(0);
    expect(breakout).toBeGreaterThan(ordinary);
    expect(breakout).toBeLessThan(150);
  });

  it("declines with age even under aggressive marketing, and is finite for invalid inputs", () => {
    const launch = calculateDailyReleaseAudienceBudget({ ...campaign, globalFans: 100_000 });
    const longTail = calculateDailyReleaseAudienceBudget({ ...campaign, globalFans: 100_000, gameDaysSinceRelease: 900 });
    expect(longTail).toBeGreaterThan(0);
    expect(longTail).toBeLessThan(launch / 3);
    expect(calculateDailyReleaseAudienceBudget({ ...base, globalFans: Number.NaN, fame: Infinity })).toBeGreaterThanOrEqual(0);
  });

  it("divides one release budget among all territories and formats without fan multiplication", () => {
    const formats = ["digital", "cd", "vinyl", "cassette"];
    const territories = Array.from({ length: 12 }, (_, i) => `country-${i}`);
    const cells = formats.flatMap((format, f) => territories.map((country, t) => ({
      key: `${format}:${country}`,
      requestedUnits: 100_000,
      weight: (4 - f) * (12 - t),
    })));
    const budget = calculateDailyReleaseAudienceBudget({ ...campaign, globalFans: 100_000 });
    const allocation = allocateReleaseDailyDemand(budget, cells);
    expect([...allocation.values()].reduce((sum, count) => sum + count, 0)).toBe(budget);
    expect([...allocation.values()].every((count) => Number.isInteger(count) && count >= 0 && count < 100_000)).toBe(true);
    expect(allocateReleaseDailyDemand(budget, [...cells].reverse())).toEqual(allocation);
    expect(allocation.get("digital:country-0")).toBeGreaterThan(allocation.get("cassette:country-11"));
  });

  it("redistributes quota when formats sell out or have low organic demand", () => {
    const allocation = allocateReleaseDailyDemand(80, [
      { key: "digital", requestedUnits: 1_000, weight: 1 },
      { key: "cd", requestedUnits: 3, weight: 1 },
      { key: "vinyl", requestedUnits: 1_000, weight: 1 },
    ]);
    expect(allocation.get("cd")).toBe(3);
    expect([...allocation.values()].reduce((sum, count) => sum + count, 0)).toBe(80);
    expect(allocateReleaseDailyDemand(0, [{ key: "digital", requestedUnits: 1_000, weight: 1 }]).get("digital")).toBe(0);
  });

  it("includes existing physical backlog inside the quota even after the inventory RPC marketing lift", () => {
    for (const paidMarketing of [0, 25, 50, 100]) {
      for (const allocatedUnits of [0, 1, 2, 10, 100, 3_500]) {
        for (const existingBacklog of [0, 100, 50_000]) {
          const plan = planPhysicalInventoryClaim({
            allocatedUnits, rawOrganicDemand: 10_000, existingBacklog, paidMarketing,
          });
          const rpcOrganic = Math.round(plan.organicInput * (1 + paidMarketing / 200));
          const rpcBacklog = Math.min(plan.backlogRequest, existingBacklog);
          expect(rpcOrganic + rpcBacklog).toBeLessThanOrEqual(allocatedUnits);
          expect(plan.maximumActualUnits).toBe(allocatedUnits);
          expect(plan.organicInput).toBeGreaterThanOrEqual(0);
          expect(plan.backlogRequest).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it("keeps sales tax/VAT, distribution, manufacturing, label and band ledger cents reconciled", () => {
    for (const physical of [false, true]) {
      const finance = calculateSaleDeductions({
        quantity: 113, unitPriceMinor: 1_799,
        taxRate: 0.20, distributionRate: physical ? 0.15 : 0.30,
        physical, manufacturerRevenueSharePercentage: 12, labelShareRate: 0.35,
      });
      expect(finance.grossMinor).toBe(
        finance.taxMinor + finance.distributorMinor + finance.manufacturerShareMinor
        + finance.labelShareMinor + finance.bandNetMinor,
      );
      expect(finance.manufacturerShareMinor).toBe(physical ? Math.round(finance.grossMinor * 0.12) : 0);
      expect(finance.preLabelNetMinor).toBe(finance.labelShareMinor + finance.bandNetMinor);
      expect(finance.bandNetMinor).toBeGreaterThan(0);
    }
  });

  it("applies the cap before claiming stock and retains the one-per-day settlement/tax path", () => {
    const worker = readFileSync("supabase/functions/generate-daily-sales/index.ts", "utf8");
    expect(worker.indexOf("allocateReleaseDailyDemand(dailyUnitBudget")).toBeLessThan(
      worker.indexOf('"claim_release_inventory"'),
    );
    expect(worker).toContain("allocatedUnits: cellBudget");
    expect(worker).toContain("p_organic_demand: claimPlan.organicInput");
    expect(worker).toContain("p_backlog_request: claimPlan.backlogRequest");
    expect(worker).toContain('"claim_next_daily_release_sale"');
    expect(worker).toContain('"finish_daily_release_sale"');
    expect(worker).toContain("sale_date: saleDate");
    expect(worker).toContain('"credit_band_sales_with_carry"');
    expect(worker).toContain('"credit_label_revenue_atomic"');
    expect(worker).toContain('"credit_city_treasury"');
    expect(worker).toContain("const labelShareDollars = labelShareCents / 100");
    expect(worker).toContain("const bandShareDollars = bandRevenueCents / 100");
  });
});
