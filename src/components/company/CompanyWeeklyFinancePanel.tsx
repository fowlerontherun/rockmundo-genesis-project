import { formatCompanyMoney } from "@/lib/companyFinancePresentation";
import { AlertTriangle, Receipt, TrendingUp } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface CompanyWeeklyFinancePanelProps {
  companyId: string;
}

const money = formatCompanyMoney;

export function CompanyWeeklyFinancePanel({ companyId }: CompanyWeeklyFinancePanelProps) {
  const { data: records = [], isLoading, isError } = useQuery({
    queryKey: ["company-weekly-finance-records", companyId],
    queryFn: async () => {
      const { data, error } = await supabase.from("company_weekly_finance_records")
        .select("*")
        .eq("company_id", companyId)
        .order("week_start", { ascending: false })
        .limit(12);
      if (error) throw error;
      return (data ?? []) as any[];
    },
    enabled: !!companyId,
  });

  const latest = records[0];
  const modifiers = latest?.performance_modifiers ?? {};
  const overheadOnly = modifiers.overhead_only === 1;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" /> Weekly Performance Estimate</CardTitle>
          <CardDescription>Last weekly settlement. Fixed overhead and permanent employment payroll are separate after the payroll cutover.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? <p className="text-sm text-muted-foreground">Loading weekly finances...</p> : isError ? <p className="text-sm text-destructive">Could not load weekly finances.</p> : !latest ? (
            <p className="text-sm text-muted-foreground">No weekly finance run has been recorded yet. The weekly processor will create the first record.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Net storefront revenue</p><p className="text-xl font-semibold text-emerald-500">{money(Number(latest.gross_revenue))}</p></div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{overheadOnly ? "Fixed operating costs" : "Recorded costs"}</p><p className="text-xl font-semibold text-amber-500">{money(Number(latest.total_costs))}</p></div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">{overheadOnly ? "Storefront result before payroll" : "Weekly storefront result"}</p><p className={`text-xl font-semibold ${Number(latest.net_profit) >= 0 ? "text-emerald-500" : "text-destructive"}`}>{money(Number(latest.net_profit))}</p></div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Recorded balance at settlement</p><p className="text-xl font-semibold">{money(Number(latest.balance_after))}</p></div>
            </div>
          )}
          {latest?.unpaid_amount > 0 && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
              <AlertTriangle className="h-4 w-4 mt-0.5 text-destructive" />
              <p><strong>Financial warning:</strong> {money(Number(latest.unpaid_amount))} could not be covered. This is an outstanding settlement amount, not proof that employee wages are suspended.</p>
            </div>
          )}
          {latest && (
            <div className="mt-4 flex flex-wrap gap-2">
              {Object.entries(modifiers).filter(([key]) => key !== 'overhead_only').map(([key, value]) => <Badge key={key} variant="outline">{key}: {Number(value).toFixed(2)}</Badge>)}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Receipt className="h-5 w-5" /> Weekly Finance History</CardTitle>
          <CardDescription>Historical weekly settlements; excludes non-storefront revenue and is not today's balance. Overhead-only rows exclude permanent salary payments, which are recorded separately.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {records.map((record) => (
            <div key={record.id} className="grid gap-2 rounded-lg border p-3 text-sm md:grid-cols-6">
              <span>{record.week_start} → {record.week_end}</span>
              <span>Net storefront revenue {money(Number(record.gross_revenue))}</span>
              <span>{record.performance_modifiers?.overhead_only === 1 ? "Payroll separate" : `Recorded wage costs ${money(Number(record.staff_wage_costs))}`}</span>
              <span>{record.performance_modifiers?.overhead_only === 1 ? "Fixed costs" : "Costs"} {money(Number(record.total_costs))}</span>
              <span className={Number(record.net_profit) >= 0 ? "text-emerald-500" : "text-destructive"}>{money(Number(record.net_profit))}</span>
              <Badge variant={record.processing_status === "processed" ? "secondary" : "destructive"}>{record.processing_status}</Badge>
            </div>
          ))}
          {records.length === 0 && <p className="text-sm text-muted-foreground">No weekly records yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
