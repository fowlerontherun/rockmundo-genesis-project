import { describe, expect, it } from "vitest";
import { companyFinanceWindowStart, companyReportingAmounts, formatCompanyMoney, isCompanyOperatingExpense, isCompanyOperatingIncome } from "./companyFinancePresentation";

describe("shared company financial presentation", () => {
  it("uses the same thirty UTC dates regardless of time of day", () => {
    expect(companyFinanceWindowStart(new Date("2026-12-01T19:40:00Z"))).toBe("2026-11-02T00:00:00.000Z");
    expect(companyFinanceWindowStart(new Date("2026-12-01T00:01:00Z"))).toBe("2026-11-02T00:00:00.000Z");
  });
  it("shows game dollars to the cent", () => {
    expect(formatCompanyMoney(11004552.82)).toBe("$11,004,552.82");
  });
  it("keeps net trading income, operating expenses and wages consistent across analytics and summaries", () => {
    const tx = [
      { transaction_type: "income", category: "revenue", amount: 1000 },
      { transaction_type: "expense", category: "operations", amount: 200 },
      { transaction_type: "salary", category: "wages", amount: -100 },
      { transaction_type: "expense", category: "tax", amount: -50 },
      { transaction_type: "investment", category: "owner_transfer", amount: 500 },
      { transaction_type: "transfer_out", category: "owner_transfer", amount: -400 },
    ];
    const income = tx.filter(isCompanyOperatingIncome).reduce((n, t) => n + Math.abs(t.amount), 0);
    const expenses = tx.filter(isCompanyOperatingExpense).reduce((n, t) => n + Math.abs(t.amount), 0);
    const analytics = tx.map(companyReportingAmounts);
    expect(analytics.reduce((n, t) => n + t.income, 0)).toBe(income);
    expect(analytics.reduce((n, t) => n + t.expense + t.wages, 0)).toBe(expenses);
    expect(income - expenses).toBe(700);
    expect(analytics.reduce((n, t) => n + t.funding, 0)).toBe(500);
    expect(analytics.reduce((n, t) => n + t.tax, 0)).toBe(50);
  });
});
