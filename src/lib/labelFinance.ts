import { supabase } from "@/integrations/supabase/client";

export const isLabelIncome = (type: string) => ["revenue", "royalty_payment"].includes(type);
export const isLabelExpense = (type: string) => ["expense", "marketing", "overhead", "advance", "distribution"].includes(type);

export function labelTransactionDirection(type: string, amount: number): "in" | "out" | "unknown" {
  if (isLabelIncome(type) || type === "deposit") return "in";
  if (isLabelExpense(type) || ["withdrawal", "upgrade"].includes(type)) return "out";
  if (type === "transfer") return amount < 0 ? "out" : amount > 0 ? "in" : "unknown";
  return "unknown";
}

export const LABEL_FINANCE_QUERY_KEYS = [
  "label-finance", "label-management", "label-transactions", "label-financials",
  "label-finance-summary", "label-overview-stats", "label-artist-breakdown",
  "label-profit-loss", "my-labels", "company-labels", "empire-dashboard",
  "user-balance", "user-cash-balance", "profile",
] as const;

// Full history is needed for aggregates, but never share its cache key with a limited activity feed.
export async function loadLabelFinancialHistory(labelId: string) {
  const pageSize = 500;
  const all: Array<{id: string; transaction_type: string; amount: number; description: string | null; created_at: string; related_contract_id: string | null}> = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("label_financial_transactions")
      .select("id,transaction_type,amount,description,created_at,related_contract_id")
      .eq("label_id", labelId).order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    all.push(...page);
    if (page.length < pageSize) return all;
  }
}

// Use the existing transactional server boundary. Legacy label cash is stored in whole game dollars.
export async function transferLabelOwnerFunds(labelId: string, amount: number, direction: "deposit" | "withdrawal") {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Enter a positive whole-dollar amount.");
  const { data, error } = await (supabase.rpc as any)("transfer_label_owner_funds", {
    p_label_id: labelId, p_amount: amount, p_direction: direction,
  });
  if (error) throw error;
  if (!data) throw new Error("Transfer could not be confirmed.");
  return data;
}
