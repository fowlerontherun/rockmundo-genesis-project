export interface TaxPeriodSummary {
  owner_type: "player" | "band";
  owner_id: string;
  tax_period: string;
  tax_jurisdiction: string;
  taxable_income_minor: number;
  deductible_expenses_minor: number;
  tax_withheld_minor: number;
  tax_paid_minor: number;
}

export function taxStatementAmounts(row: TaxPeriodSummary) {
  // These legacy summaries are stored in USD cents, not the dashboard's default currency.
  const taxable = row.taxable_income_minor;
  const deductions = row.deductible_expenses_minor;
  return {
    gross: taxable + deductions,
    deductions,
    taxable,
    withheld: row.tax_withheld_minor,
    paid: row.tax_paid_minor,
    netAfterCostsAndTax: taxable - row.tax_withheld_minor,
  };
}
