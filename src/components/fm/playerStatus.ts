import type { FinanceCommandCenter } from "@/lib/api/financeCommandCenter";
import { formatCurrencyMinor } from "@/services/banking/currency";

export function money(amount: unknown, currency: unknown) {
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) ||
    typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return null;
  return formatCurrencyMinor(amount, currency);
}

// Only the personal bank accounts in the verified command centre snapshot.
// Do not use net worth, goals, the wallet or band treasuries as a bank balance.
export function personalBank(snapshot: FinanceCommandCenter | undefined, profileId: string) {
  if (!snapshot || snapshot.profileId !== profileId) return null;
  const accounts = snapshot.banking?.accounts;
  if (!Array.isArray(accounts)) return null;
  if (!accounts.length) return "No accounts";
  const totals = new Map<string, number>();
  for (const account of accounts) {
    if (!account || !money(account.balanceMinor, account.currencyCode)) return null;
    const { balanceMinor, currencyCode } = account;
    const total = (totals.get(currencyCode) ?? 0) + balanceMinor;
    if (!Number.isSafeInteger(total)) return null;
    totals.set(currencyCode, total);
  }
  return Array.from(totals, ([code, amount]) => money(amount, code)).join(" · ");
}

export function localTime(date: Date, zone?: string | null) {
  if (!zone) return null;
  try {
    return date.toLocaleTimeString(undefined, { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  } catch { return null; }
}

export function vital(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return null;
  return { value, status: value < 20 ? "Critical" : value < 40 ? "Low" : null };
}
