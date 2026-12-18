import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const portfolio = readFileSync("src/pages/MyCompanies.tsx", "utf8");
const detail = readFileSync("src/pages/CompanyDetail.tsx", "utf8");

describe("Company management drilldowns", () => {
  it("retains portfolio sections and festival hash navigation", () => {
    for (const tab of ["all", "finances", "reports", "holding", "subsidiaries", "synergies", "festivals"]) {
      expect(portfolio).toContain(`<SummaryTab tab="${tab}"`);
    }
    expect(portfolio).toContain('location.hash === "#festivals"');
    expect(portfolio).toContain('hash: value === "festivals" ? "#festivals" : ""');
  });
  it("links portfolio finance and report sections directly to company details", () => {
    expect(portfolio).toContain('?tab=${section === "finances" ? "finances" : "analytics"}');
    expect(portfolio).toContain('?tab=employees');
    expect(detail).toContain('params.get("tab")');
    expect(detail).toContain('onValueChange={changeTab}');
    for (const tab of ["finances", "employees", "analytics", "operations", "jobs"]) {
      expect(detail).toContain(`<TabsContent value="${tab}"`);
      expect(detail).toContain(`changeTab("${tab}")`);
    }
  });
  it("defers tax and transaction queries outside the relevant detail sections", () => {
    expect(portfolio).toContain("useAllCompanyTaxRecords(showSummary ? companyIds : [])");
    expect(detail).toContain('useCompanyTransactions(requestedTab === "finances" ? companyId : undefined)');
    expect(detail).toContain('transactionsError ? "Unavailable" : transactions.length');
  });
  it("retains existing owner restrictions and finance workflows", () => {
    expect(detail).toContain("isOwner={company.owner_id === userId}");
    for (const component of ["CompanyWeeklyFinancePanel", "CompanyFinanceDialog", "CompanyTaxOverview", "CompanyEmployeeRoster", "CompanyShiftBoard"]) {
      expect(detail).toContain(`<${component}`);
    }
  });
});
