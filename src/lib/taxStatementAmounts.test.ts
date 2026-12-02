import { describe, expect, it } from "vitest";
import { taxStatementAmounts, type TaxPeriodSummary } from "./taxStatementAmounts";

const base: TaxPeriodSummary = {
  owner_type: "player", owner_id: "p", tax_period: "2026-12", tax_jurisdiction: "city:test",
  taxable_income_minor: 10000, deductible_expenses_minor: 0, tax_withheld_minor: 1000, tax_paid_minor: 1000,
};

describe("tax statement amounts", () => {
  it("shows personal gross and net without deducting tax twice", () => {
    expect(taxStatementAmounts(base)).toEqual({ gross: 10000, deductions: 0, taxable: 10000, withheld: 1000, paid: 1000, netAfterCostsAndTax: 9000 });
  });
  it("adds recorded band costs back to taxable income to reconstruct gross", () => {
    expect(taxStatementAmounts({ ...base, owner_type: "band", deductible_expenses_minor: 4000, tax_paid_minor: 500 }))
      .toEqual({ gross: 14000, deductions: 4000, taxable: 10000, withheld: 1000, paid: 500, netAfterCostsAndTax: 9000 });
  });
});
