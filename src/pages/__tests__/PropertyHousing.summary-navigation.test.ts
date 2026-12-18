import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const housing = readFileSync("src/pages/Housing.tsx", "utf8");
const marketplace = readFileSync("src/pages/PropertyHub.tsx", "utf8");
const mortgage = readFileSync("src/pages/MortgageJourney.tsx", "utf8");

describe("Property and housing summary navigation", () => {
  it("prioritises owned properties and keeps buy and rent deep links", () => {
    expect(housing).toContain('requestedTab === "buy" || requestedTab === "rent" ? requestedTab : "owned"');
    for (const tab of ["owned", "buy", "rent"]) {
      expect(housing).toContain(`<SummaryTab tab="${tab}"`);
      expect(housing).toContain(`<TabsContent value="${tab}"`);
    }
    expect(housing).toContain('useHousingTypes(tab === "buy" ? activeCountry : null)');
    expect(housing).toContain('to="/finance/mortgages"');
  });
  it("keeps persistent listings separate from personal housing", () => {
    expect(marketplace).toContain("Marketplace records · not owned homes");
    expect(marketplace).toContain('to="/housing?tab=owned"');
    expect(marketplace).toContain('aria-label="Search property listings"');
    expect(marketplace).toContain('loadState === "ready" && visibleProperties.map');
    expect(marketplace).toContain("Mortgage unavailable for this listing");
  });
  it("loads mortgage schedules only on expansion and isolates character state", () => {
    expect(mortgage).toContain('key={profileId + ":" + mortgageId}');
    expect(mortgage).toContain("if (!scheduleOpen) return;");
    expect(mortgage).toContain("loadSchedule(mortgageId)");
    expect(mortgage).toContain("if (active) setSchedule(value)");
    expect(mortgage).toContain("Number.isFinite(amountMinor)");
    expect(mortgage).toContain("Number.isFinite(equity.ltv_bps)");
  });
  it("retains existing server-side mortgage and housing actions", () => {
    for (const operation of ["submitMortgageApplication", "reserveOffer", "loadDashboard"]) expect(mortgage).toContain(operation);
    for (const action of ["buyProperty.mutate", "startRental.mutate", "endRental.mutate", "sellProperty.mutate", "toggleRentOut.mutate"]) expect(housing).toContain(action);
  });
});
