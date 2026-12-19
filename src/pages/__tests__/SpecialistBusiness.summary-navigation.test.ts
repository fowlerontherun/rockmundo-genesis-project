import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (name: string) => readFileSync(`src/pages/${name}.tsx`, "utf8");

describe("Specialist business summary navigation", () => {
  it.each([
    ["Merchandise", ["overview","sales","add-product","manage-product","variants","designer","manager","costs"]],
    ["MerchFactoryManagement", ["catalog","production","workers","contracts"]],
    ["VenueBusinessManagement", ["bookings","staff","upgrades","finances"]],
    ["RecordingStudioBusinessManagement", ["staff","gear","upgrades","finances"]],
    ["RehearsalStudioBusinessManagement", ["staff","equipment","upgrades","finances"]],
    ["LogisticsCompanyManagement", ["fleet","drivers","contracts","upgrades"]],
    ["SecurityFirmManagement", ["guards","contracts","upgrades"]],
  ] as const)("retains every section in %s", (page, tabs) => {
    const source = read(page);
    expect(source).toContain("useSectionTab(");
    for (const tab of tabs) {
      expect(source).toContain(`<SummaryTab tab="${tab}"`);
      expect(source).toContain(`<TabsContent value="${tab}"`);
    }
  });
  it("uses the resolved rehearsal room ID rather than a company ID", () => {
    const source = read("RehearsalStudioBusinessManagement");
    for (const hook of ["Staff", "Equipment", "Upgrades"]) expect(source).toContain(`useRehearsalRoom${hook}(studio?.id)`);
    expect(source).toContain('useRehearsalRoomTransactions(tab === "finances" ? studio?.id : undefined)');
  });
  it("defers financial ledgers and exposes errors", () => {
    expect(read("VenueBusinessManagement")).toContain('useVenueFinancials(tab === "finances" ? actualVenueId : undefined)');
    expect(read("RecordingStudioBusinessManagement")).toContain('useRecordingStudioTransactions(tab === "finances" ? actualStudioId : undefined)');
    for (const page of ["VenueBusinessManagement", "RecordingStudioBusinessManagement", "RehearsalStudioBusinessManagement"]) expect(read(page)).toContain("Ledger unavailable.");
  });
  it("distinguishes stock revenue from realised sales and scopes player level", () => {
    const source = read("Merchandise");
    expect(source).toContain("Potential stock revenue · not sales");
    expect(source).toContain("profile?.level");
    expect(source).toContain("Merchandise inventory unavailable.");
    expect(source).toContain("merchandiseId={selectedProduct?.id ?? null}");
    expect(source).toContain("<MerchInventoryProductionPanel");
    expect(source).toContain("<SalesAnalyticsTab");
  });
  it("validates URL sections and preserves other parameters", () => {
    const source = readFileSync("src/hooks/useSectionTab.ts", "utf8");
    expect(source).toContain("allowedTabs.includes(requested as T)");
    expect(source).toContain("new URLSearchParams(params)");
    expect(source).toContain('next.delete("tab")');
  });
});
