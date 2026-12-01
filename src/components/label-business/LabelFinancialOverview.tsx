import { formatCompanyMoney } from "@/lib/companyFinancePresentation";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { labelTransactionDirection } from "@/lib/labelFinance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DollarSign, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { useLabelFinancials } from "@/hooks/useLabelBusiness";
import { TRANSACTION_TYPES } from "@/types/label-business";
import { formatDistanceToNow } from "date-fns";

interface LabelFinancialOverviewProps {
  labelId: string;
  operatingBudget?: number;
  advancePool?: number;
  marketingBudget?: number;
}

export function LabelFinancialOverview({ 
  labelId, 
  operatingBudget = 0,
  advancePool = 0,
  marketingBudget = 0 
}: LabelFinancialOverviewProps) {
  const { data: transactions, isLoading } = useLabelFinancials(labelId);
  
  const recentTransactions = transactions?.slice(0, 10) || [];
  
  const { data: summary, isError: summaryError } = useQuery({
    queryKey: ["label-finance-summary", labelId],
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("get_label_management_stats", { p_label_id: labelId });
      if (error) throw error;
      return {
        totalRevenue: Number(data?.label_revenue ?? 0),
        totalMarketing: Number(data?.marketing_spend ?? 0),
        totalExpenses: Number(data?.total_expenses ?? 0),
        netPL: Number(data?.net_profit ?? 0),
      };
    },
    enabled: !!labelId,
  });

  return (
    <div className="space-y-4">
      {summaryError && <p role="alert" className="text-destructive text-sm">Lifetime totals unavailable. Refresh to retry.</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-primary" />
              <span className="text-sm text-muted-foreground">Operating Budget</span>
            </div>
            <p className="text-2xl font-bold mt-1">${operatingBudget.toLocaleString()}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-warning" />
              <span className="text-sm text-muted-foreground">Advance Pool</span>
            </div>
            <p className="text-2xl font-bold mt-1">${advancePool.toLocaleString()}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-green-500" />
              <span className="text-sm text-muted-foreground">Lifetime Revenue</span>
            </div>
            <p className="text-2xl font-bold mt-1 text-green-500">{summary ? `${summary.totalRevenue.toLocaleString()}` : "—"}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-red-500" />
              <span className="text-sm text-muted-foreground">Lifetime Operating Expenses</span>
            </div>
            <p className="text-2xl font-bold mt-1 text-red-500">{summary ? `${summary.totalExpenses.toLocaleString()}` : "—"}</p>
          </CardContent>
        </Card>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Recent Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-4 text-muted-foreground">Loading...</div>
          ) : recentTransactions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <DollarSign className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>No transactions recorded yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentTransactions.map((transaction) => {
                const typeInfo = TRANSACTION_TYPES.find(t => t.value === transaction.transaction_type);
                const direction = labelTransactionDirection(transaction.transaction_type, transaction.amount);
                
                return (
                  <div 
                    key={transaction.id} 
                    className="flex items-center justify-between py-2 border-b border-border last:border-0"
                  >
                    <div className="flex items-center gap-3">
                      <Badge variant="outline" className="capitalize">
                        {typeInfo?.label || transaction.transaction_type}
                      </Badge>
                      <span className="text-sm text-muted-foreground">
                        {transaction.description || 'No description'}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`font-medium ${direction === 'in' ? 'text-green-500' : direction === 'out' ? 'text-red-500' : 'text-muted-foreground'}`}>
                        {direction === 'in' ? '+' : direction === 'out' ? '-' : ''}${Math.abs(transaction.amount).toLocaleString()}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(transaction.created_at), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
