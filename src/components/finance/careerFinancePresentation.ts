/** Presentation-only currency boundary: never merge or convert recorded currencies. */
export function primaryCurrencyLedger<T extends { currencyCode: string }>(rows: readonly T[], currencyCode: string): T[] {
  return rows.filter(row => row.currencyCode === currencyCode);
}
