import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { fromMinorUnits } from "@/services/finance/financeService";

async function loadPrimaryCashAccount(profileId: string | null | undefined) {
  if (!profileId) throw new Error("No active character");
  const { data: account, error } = await (supabase as any).from("financial_accounts")
    .select("id,current_balance_minor,reserved_balance_minor,available_balance_minor,default_currency_code")
    .eq("owner_type", "player").eq("owner_id", profileId).eq("is_primary", true).single();
  if (error) throw error;
  if (!account) throw new Error("No cash account");
  return {
    ...account,
    currentBalance: fromMinorUnits(account.current_balance_minor),
    reservedBalance: fromMinorUnits(account.reserved_balance_minor),
    availableBalance: fromMinorUnits(account.available_balance_minor),
  };
}

// Today only needs the available balance, not any ledger history.
export function useCashAccount(enabled = true) {
  const { profileId, isLoading: isProfileLoading } = useActiveProfile();
  const accountProfileId = enabled && !isProfileLoading ? profileId : null;
  const account = useQuery({
    queryKey: ["player-primary-cash-account", accountProfileId],
    enabled: !!accountProfileId,
    queryFn: () => loadPrimaryCashAccount(accountProfileId),
  });
  return { ...account, isProfileLoading };
}

export const useFinancialHistory = (limit = 25) => {
  const { profileId } = useActiveProfile();
  return useQuery({
    queryKey: ["financial-ledger-history", profileId, limit],
    enabled: !!profileId,
    queryFn: async () => {
      const account = await loadPrimaryCashAccount(profileId);
      const { data: transactions, error: txError } = await (supabase as any).from("financial_transactions").select("id,created_at,description,transaction_category,status,gross_amount_minor,source_account_id,destination_account_id").or(`source_account_id.eq.${account.id},destination_account_id.eq.${account.id}`).order("created_at", { ascending: false }).limit(limit);
      if (txError) throw txError;
      return { account, transactions: (transactions ?? []).map((tx: any) => ({ ...tx, moneyIn: tx.destination_account_id === account.id ? fromMinorUnits(tx.gross_amount_minor) : 0, moneyOut: tx.source_account_id === account.id ? fromMinorUnits(tx.gross_amount_minor) : 0 })) };
    },
  });
};
