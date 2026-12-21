import { describe, expect, it } from "vitest";
import { companyScene, recordedCompanyMoney, matchesCompany, craftingSessionCounts } from "./businessPresentation";
describe("business workspace presentation", () => {
  it("uses registered industry art with safe fallback", () => {
    expect(companyScene("recording_studio")).toBe("studio");
    expect(companyScene("factory")).toBe("merch");
    expect(companyScene("__proto__")).toBe("office");
    expect(companyScene(null)).toBe("office");
  });
  it("preserves genuine zero and negative balances, not missing balances", () => {
    expect(recordedCompanyMoney(0)).toBe("$0.00");
    expect(recordedCompanyMoney(-25.5)).toBe("-$25.50");
    expect(recordedCompanyMoney(null)).toBe("Unavailable");
    expect(recordedCompanyMoney(NaN)).toBe("Unavailable");
  });
  it("matches only loaded company data", () => {
    const c = {name:"Sound City",company_type:"recording_studio",headquarters_city:{name:"London",country:"UK"}};
    expect(matchesCompany(c," london ")).toBe(true);
    expect(matchesCompany(c,"recording studio")).toBe(true);
    expect(matchesCompany(c,"sound city")).toBe(true);
    expect(matchesCompany(c,"Paris")).toBe(false);
  });
  it("distinguishes in-progress builds from completed and collected records", () => {
    expect(craftingSessionCounts([{status:"in_progress"},{status:"completed"},{status:"collected"},{status:"failed"}]).map(m=>m.value)).toEqual([1,1]);
    expect(craftingSessionCounts([]).map(m=>m.value)).toEqual([0,0]);
  });
});
