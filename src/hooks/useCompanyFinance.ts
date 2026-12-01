import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { transferCompanyFunds } from "@/lib/api/companyFundTransfers";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useToast } from "@/components/ui/use-toast";

import { COMPANY_BALANCE_QUERY_KEYS } from "./useCompanyBalanceDeduction";

// RockMundo company values are game dollars, not converted real-world money.
export const formatCompanyMoney = (amount: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);

/** Thirty UTC calendar dates, including today, consistently across reports. */
export function companyFinanceWindowStart(now = new Date(), days = 30): string {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start.toISOString();
}

export interface CompanyTransaction {
  id: string;
  company_id: string;
  transaction_type: string;
  amount: number;
  description: string | null;
  category: string | null;
  created_at: string;
}

export interface CompanyTaxRecord {
  id: string;
  company_id: string;
  tax_period: string;
  gross_revenue: number;
  deductible_expenses: number;
  taxable_income: number;
  tax_rate: number;
  tax_amount: number;
  tax_type: string;
  penalty_amount: number;
  status: "pending" | "paid" | "overdue";
  due_date: string;
  paid_at: string | null;
  created_at: string;
}

export const isCompanyOperatingIncome = (transaction: CompanyTransaction) =>
  transaction.transaction_type === "income" && transaction.category !== "tax";

export const isCompanyOperatingExpense = (transaction: CompanyTransaction) =>
  ["expense", "salary"].includes(transaction.transaction_type) && transaction.category !== "tax";

/** Fetch the full period instead of silently dropping rows at the API page limit. */
export async function loadCompanyTransactionsSince(companyIds: string[], since: string): Promise<CompanyTransaction[]> {
  if (companyIds.length === 0) return [];
  const all: CompanyTransaction[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("company_transactions")
      .select("id, company_id, transaction_type, amount, description, category, created_at")
      .in("company_id", companyIds)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = (data || []) as CompanyTransaction[];
    all.push(...page);
    if (page.length < pageSize) return all;
  }
}

export const useCompanyBalance = (companyId: string | undefined) =>
  useQuery({
    queryKey: ["company-balance", companyId],
    queryFn: async () => {
      if (!companyId) return null;
      const { data, error } = await supabase
        .from("companies")
        .select("id, name, balance, weekly_operating_costs, is_bankrupt, negative_balance_since, company_type")
        .eq("id", companyId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });

export const useCompanyTransactions = (companyId: string | undefined, limit = 50) =>
  useQuery<CompanyTransaction[]>({
    queryKey: ["company-transactions", companyId, limit],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("company_transactions")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data || []) as CompanyTransaction[];
    },
    enabled: !!companyId,
  });

export const useCompanyIncomeExpenses = (companyId: string | undefined) =>
  useQuery({
    queryKey: ["company-income-expenses", companyId],
    queryFn: async () => {
      if (!companyId) {
        return {
          monthlyIncome: 0,
          monthlyExpenses: 0,
          dailyIncome: 0,
          dailyExpenses: 0,
          recentTransactions: [] as CompanyTransaction[],
        };
      }

      const txns = await loadCompanyTransactionsSince([companyId], companyFinanceWindowStart());
      const monthlyIncome = txns
        .filter(isCompanyOperatingIncome)
        .reduce((sum, transaction) => sum + Math.abs(Number(transaction.amount)), 0);
      const monthlyExpenses = txns
        .filter(isCompanyOperatingExpense)
        .reduce((sum, transaction) => sum + Math.abs(Number(transaction.amount)), 0);

      return {
        monthlyIncome,
        monthlyExpenses,
        dailyIncome: monthlyIncome / 30,
        dailyExpenses: monthlyExpenses / 30,
        recentTransactions: txns,
      };
    },
    enabled: !!companyId,
  });

export const useCompanyTaxRecords = (companyId: string | undefined) =>
  useQuery<CompanyTaxRecord[]>({
    queryKey: ["company-tax-records", companyId],
    queryFn: async () => {
      if (!companyId) return [];
      const { data, error } = await supabase
        .from("company_tax_records")
        .select("*")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(24);
      if (error) throw error;
      return (data || []) as CompanyTaxRecord[];
    },
    enabled: !!companyId,
  });

export const useAllCompanyTaxRecords = (companyIds: string[]) =>
  useQuery<CompanyTaxRecord[]>({
    queryKey: ["all-company-tax-records", companyIds],
    queryFn: async () => {
      if (companyIds.length === 0) return [];
      const { data, error } = await supabase
        .from("company_tax_records")
        .select("*")
        .in("company_id", companyIds)
        .in("status", ["pending", "overdue"])
        .order("due_date", { ascending: true });
      if (error) throw error;
      return (data || []) as CompanyTaxRecord[];
    },
    enabled: companyIds.length > 0,
  });

export const useUserCashBalance = () => {
  const { profileId } = useActiveProfile();
  return useQuery({
    queryKey: ["user-cash-balance", profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const { data, error } = await supabase.from("profiles").select("id, cash").eq("id", profileId).single();
      if (error) throw error;
      return data;
    },
    enabled: !!profileId,
  });
};

const invalidateCompany = (queryClient: ReturnType<typeof useQueryClient>) => {
  // Group summaries and transfer lists can contain either side of a movement.
  COMPANY_BALANCE_QUERY_KEYS.forEach(key => void queryClient.invalidateQueries({ queryKey: [key] }));
};

export const useDepositToCompany = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ companyId, amount }: { companyId: string; amount: number; profileId: string }) =>
      transferCompanyFunds({ transferKind: "deposit", companyId, amount }),
    onSuccess: (_, variables) => {
      invalidateCompany(queryClient);
      queryClient.invalidateQueries({ queryKey: ["user-cash-balance"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast({ title: "Deposit Successful", description: `${formatCompanyMoney(variables.amount)} deposited to company.` });
    },
    onError: (error: Error) =>
      toast({ title: "Deposit Failed", description: error.message, variant: "destructive" }),
  });
};

export const useWithdrawFromCompany = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ companyId, amount }: { companyId: string; amount: number; profileId: string }) =>
      transferCompanyFunds({ transferKind: "withdrawal", companyId, amount }),
    onSuccess: (_, variables) => {
      invalidateCompany(queryClient);
      queryClient.invalidateQueries({ queryKey: ["user-cash-balance"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast({ title: "Withdrawal Successful", description: `${formatCompanyMoney(variables.amount)} withdrawn from company.` });
    },
    onError: (error: Error) =>
      toast({ title: "Withdrawal Failed", description: error.message, variant: "destructive" }),
  });
};

export const useTransferBetweenCompanies = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ fromCompanyId, toCompanyId, amount }: {
      fromCompanyId: string;
      toCompanyId: string;
      amount: number;
      fromName: string;
      toName: string;
    }) =>
      transferCompanyFunds({
        transferKind: "intercompany",
        companyId: fromCompanyId,
        destinationCompanyId: toCompanyId,
        amount,
      }),
    onSuccess: (_, variables) => {
      invalidateCompany(queryClient);
      toast({
        title: "Transfer Successful",
        description: `${formatCompanyMoney(variables.amount)} transferred from ${variables.fromName} to ${variables.toName}.`,
      });
    },
    onError: (error: Error) =>
      toast({ title: "Transfer Failed", description: error.message, variant: "destructive" }),
  });
};

export const usePayCompanyTax = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ taxRecordId }: { taxRecordId: string; companyId: string }) => {
      const { data, error } = await (supabase.rpc as any)("pay_company_tax", {
        p_tax_record_id: taxRecordId,
      });
      if (error) throw error;
      if (!data) throw new Error("company_tax_payment_empty_response");
      return data;
    },
    onSuccess: (_, variables) => {
      invalidateCompany(queryClient);
      queryClient.invalidateQueries({ queryKey: ["company-tax-records", variables.companyId] });
      queryClient.invalidateQueries({ queryKey: ["all-company-tax-records"] });
      toast({ title: "Tax Paid", description: "Tax payment processed successfully." });
    },
    onError: (error: Error) =>
      toast({ title: "Payment Failed", description: error.message, variant: "destructive" }),
  });
};
