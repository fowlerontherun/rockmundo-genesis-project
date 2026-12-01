// Game dollars in major units. Never convert or round differently between company screens.
export const formatCompanyMoney = (amount: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);

/** Thirty UTC calendar dates, including today, consistently across reports. */
export function companyFinanceWindowStart(now = new Date(), days = 30): string {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start.toISOString();
}

type ReportTransaction = { transaction_type: string; category: string | null; amount: number | string };

export function isCompanyOperatingIncome(transaction: ReportTransaction) {
  return transaction.transaction_type === "income" && transaction.category !== "tax";
}

export function isCompanyOperatingExpense(transaction: ReportTransaction) {
  return ["expense", "salary"].includes(transaction.transaction_type) && transaction.category !== "tax";
}

/** Amounts are historically mixed-sign. Classify by type, not by sign. */
export function companyReportingAmounts(transaction: ReportTransaction) {
  const amount = Math.abs(Number(transaction.amount) || 0);
  const income = isCompanyOperatingIncome(transaction) ? amount : 0;
  const expense = isCompanyOperatingExpense(transaction) ? amount : 0;
  const wages = expense && (transaction.transaction_type === "salary" || ["wages", "payroll", "salary"].includes(transaction.category ?? "")) ? expense : 0;
  const tax = transaction.transaction_type === "tax" || transaction.category === "tax" ? amount : 0;
  const refund = transaction.transaction_type === "transfer_in" && transaction.category === "tax_refund" ? amount : 0;
  const funding = ["investment", "funding", "transfer_in"].includes(transaction.transaction_type) && transaction.category !== "tax_refund" ? amount : 0;
  return { income, expense: expense - wages, wages, tax, funding, refund };
}
