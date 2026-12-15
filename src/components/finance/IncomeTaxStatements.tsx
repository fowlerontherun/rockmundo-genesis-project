import { useQuery } from "@tanstack/react-query";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatMinorMoney } from "@/lib/financeFormatting";
import { taxStatementAmounts, type TaxPeriodSummary } from "@/lib/taxStatementAmounts";

const money = (minor: number) => formatMinorMoney(minor, "USD", 2);

export function IncomeTaxStatements({ bandId }: { bandId?: string }) {
  const { profileId } = useActiveProfile();
  const ownerId = bandId ?? profileId;
  const ownerType = bandId ? "band" : "player";
  const query = useQuery({
    queryKey: ["income-tax-statements", profileId, ownerType, ownerId],
    enabled: Boolean(profileId && ownerId),
    queryFn: async (): Promise<TaxPeriodSummary[]> => {
      if (!ownerId) return [];
      // The database's owner-only RLS is authoritative, including band finance permissions.
      const { data, error } = await (supabase.from as any)("tax_period_summaries")
        .select("owner_type,owner_id,tax_period,tax_jurisdiction,taxable_income_minor,deductible_expenses_minor,tax_withheld_minor,tax_paid_minor")
        .eq("owner_type", ownerType)
        .eq("owner_id", ownerId)
        .order("tax_period", { ascending: false })
        .limit(12);
      if (error) throw new Error(error.message);
      return (data ?? []) as TaxPeriodSummary[];
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  if (!profileId || !ownerId) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{bandId ? "Band income tax" : "Personal income tax"}</CardTitle>
        <CardDescription>Monthly city-tax statements in USD (legacy game cash). Only recorded taxable income is included; national obligations are not yet assessed.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.isLoading ? <p className="text-sm text-muted-foreground">Loading tax statements…</p>
          : query.isError ? <div role="alert" className="space-y-2"><p className="text-sm">Tax statements could not be loaded.</p><Button variant="outline" size="sm" onClick={() => void query.refetch()}>Retry</Button></div>
          : !query.data?.length ? <p className="text-sm text-muted-foreground">No recorded tax statements are available to you yet. This does not establish that no tax is due.</p>
          : query.data.map((row) => {
            const amounts = taxStatementAmounts(row);
            return (
              <div key={`${row.tax_period}-${row.tax_jurisdiction}`} className="space-y-2 rounded-lg border p-3">
                <p className="font-medium">{row.tax_period} (UTC) · {row.tax_jurisdiction ?? "Jurisdiction unavailable"}</p>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div><dt className="text-muted-foreground">Recorded gross income</dt><dd className="tabular-nums break-words">{money(amounts.gross)}</dd></div>
                  <div><dt className="text-muted-foreground">Recorded deductible costs</dt><dd className="tabular-nums break-words">{money(amounts.deductions)}</dd></div>
                  <div><dt className="text-muted-foreground">Taxable income</dt><dd className="tabular-nums break-words">{money(amounts.taxable)}</dd></div>
                  <div><dt className="text-muted-foreground">Tax withheld</dt><dd className="tabular-nums break-words">{money(amounts.withheld)}</dd></div>
                  <div><dt className="text-muted-foreground">Tax recorded as paid</dt><dd className="tabular-nums break-words">{money(amounts.paid)}</dd></div>
                  <div><dt className="text-muted-foreground">Income after recorded costs and tax</dt><dd className="tabular-nums break-words">{money(amounts.netAfterCostsAndTax)}</dd></div>
                </dl>
              </div>
            );
          })}
      </CardContent>
    </Card>
  );
}
