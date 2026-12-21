import { uiV2Class } from "@/config/uiV2";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Circle, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FMFilterBar, type FilterPill } from "@/components/fm/FMFilterBar";
import type { FinancialTransaction, FinancialTransactionType } from "@/hooks/useFinances";
import { formatMoney } from "@/lib/financeFormatting";

const SOURCE_LABELS: Record<string, string> = {
  gig_performance: "Gig Performance",
  recording: "Recording",
  release: "Release Revenue",
  bank_transfer: "Account Transfer",
  bank_deposit: "Bank Deposit",
  bank_withdrawal: "Bank Withdrawal",
  merchandise: "Merchandise",
  streaming: "Streaming",
  manufacturing: "Manufacturing",
  marketing: "Marketing",
  equipment: "Equipment",
  travel: "Travel",
};

const labelFor = (source: string) =>
  SOURCE_LABELS[source] || source.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

interface TransactionsListProps {
  transactions: FinancialTransaction[];
  currencyCode: string;
}

type TypeFilter = "all" | FinancialTransactionType;

const TypeBadge = ({ type }: { type: FinancialTransactionType }) => {
  if (type === "income") return <Badge variant="outline" className="text-fm-good border-fm-good/30"><ArrowUpRight className="mr-1 h-3 w-3" />Income</Badge>;
  if (type === "expense") return <Badge variant="outline" className="text-fm-bad border-fm-bad/30"><ArrowDownRight className="mr-1 h-3 w-3" />Expense</Badge>;
  if (type === "transfer") return <Badge variant="outline" className="text-blue-500 border-blue-500/30"><ArrowLeftRight className="mr-1 h-3 w-3" />Transfer</Badge>;
  return <Badge variant="outline"><Circle className="mr-1 h-2.5 w-2.5" />Activity</Badge>;
};

export const TransactionsList = ({ transactions, currencyCode }: TransactionsListProps) => {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(25);
  const [currencyFilter, setCurrencyFilter] = useState("all");
  const availableCurrencies = useMemo(() => Array.from(new Set(transactions.map(item => item.currencyCode))).sort(), [transactions]);

  const counts = useMemo(() => {
    const result = { all: transactions.length, income: 0, expense: 0, transfer: 0, other: 0 };
    transactions.forEach((transaction) => { result[transaction.type] += 1; });
    return result;
  }, [transactions]);

  const sources = useMemo(() => Array.from(new Set(transactions.map((transaction) => transaction.source))).sort(), [transactions]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return transactions.filter((transaction) => {
      if (currencyFilter !== "all" && transaction.currencyCode !== currencyFilter) return false;
      if (typeFilter !== "all" && transaction.type !== typeFilter) return false;
      if (sourceFilter !== "all" && transaction.source !== sourceFilter) return false;
      if (!query) return true;
      return `${transaction.description ?? ""} ${transaction.bandName ?? ""} ${labelFor(transaction.source)}`.toLowerCase().includes(query);
    });
  }, [transactions, typeFilter, sourceFilter, search, currencyFilter]);

  const totals = useMemo(() => {
    const byCurrency = new Map<string, { code: string; income: number; expenses: number }>();
    for (const item of filtered) {
      let total = byCurrency.get(item.currencyCode);
      if (!total) {
        total = { code: item.currencyCode, income: 0, expenses: 0 };
        byCurrency.set(item.currencyCode, total);
      }
      if (item.externalCashFlow && item.type === "income") total.income += item.amount;
      if (item.externalCashFlow && item.type === "expense") total.expenses += item.amount;
    }
    return Array.from(byCurrency.values()).sort((a, b) => a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
  }, [filtered]);
  const visible = filtered.slice(0, limit);
  const pills: FilterPill<TypeFilter>[] = [
    { value: "all", label: "All", count: counts.all },
    { value: "income", label: "Income", count: counts.income },
    { value: "expense", label: "Expense", count: counts.expense },
    { value: "transfer", label: "Transfers", count: counts.transfer },
  ];

  if (!transactions.length) {
    return (
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><History className="h-4 w-4" /> Transaction History</CardTitle><CardDescription>Canonical financial activity</CardDescription></CardHeader>
        <CardContent className="flex h-[200px] items-center justify-center"><div className="text-center"><History className="mx-auto h-8 w-8 text-fm-fg-muted/50" /><p className="mt-2 text-xs text-fm-fg-muted">No canonical transactions yet.</p></div></CardContent>
      </Card>
    );
  }

  return (
    <Card className={uiV2Class ? "rm-game-panel min-w-0" : undefined}>
      <CardHeader className={uiV2Class ? "p-3 pb-1" : undefined}>
        <CardTitle className="flex items-center gap-2"><History className="h-4 w-4" /> Transaction History</CardTitle>
        <CardDescription>
          <span className="block">Totals for matching loaded transactions, not lifetime activity.</span>
          {totals.map(total => <span key={total.code} className="block">{total.code}: {formatMoney(total.income, total.code, 2)} external income · {formatMoney(total.expenses, total.code, 2)} external spending</span>)}
          {filtered.length !== transactions.length && <> • {filtered.length} of {transactions.length} match filters</>}
        </CardDescription>
      </CardHeader>
      <CardContent className={uiV2Class ? "space-y-2 p-3" : "space-y-2"}>
        <FMFilterBar
          label="Filter"
          search={search}
          onSearchChange={(value) => { setSearch(value); setLimit(25); }}
          searchPlaceholder="Search description, source or band…"
          pills={pills}
          activePill={typeFilter}
          onPillChange={(value) => { setTypeFilter(value as TypeFilter); setLimit(25); }}
          right={<>
            {availableCurrencies.length > 1 && <select aria-label="Filter transaction currency" value={currencyFilter} onChange={event => { setCurrencyFilter(event.target.value); setLimit(25); }} className="min-h-9 rounded-lg border border-fm-border bg-fm-panel px-2 text-xs"><option value="all">All currencies</option>{availableCurrencies.map(code => <option key={code} value={code}>{code}</option>)}</select>}
            <select aria-label="Filter transaction source" value={sourceFilter} onChange={(event) => { setSourceFilter(event.target.value); setLimit(25); }} className="min-h-9 rounded-lg border border-fm-border bg-fm-panel px-1.5 text-xs text-fm-fg focus:border-fm-accent focus:outline-none">
              <option value="all">All sources</option>
              {sources.map((source) => <option key={source} value={source}>{labelFor(source)}</option>)}
            </select>
            <Button size="sm" variant="ghost" onClick={() => { setSearch(""); setTypeFilter("all"); setSourceFilter("all"); setCurrencyFilter("all"); setLimit(25); }}>Clear filters</Button>
          </>}
        />

        <p className="text-xs text-muted-foreground" role="status">Showing {visible.length} of {filtered.length} matching loaded transactions</p>
        <Table aria-label={uiV2Class ? "Matching canonical transactions" : undefined}>
          <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Source</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
          <TableBody>
            {!visible.length ? (
              <TableRow><TableCell colSpan={5} className="py-6 text-center text-fm-fg-muted">No transactions match your filters.</TableCell></TableRow>
            ) : visible.map((transaction) => (
              <TableRow key={transaction.id}>
                <TableCell className="text-fm-fg-muted">{format(new Date(transaction.date), "dd MMM yyyy")}</TableCell>
                <TableCell><TypeBadge type={transaction.type} /></TableCell>
                <TableCell className="font-medium">{labelFor(transaction.source)}</TableCell>
                <TableCell className="min-w-[160px] max-w-[320px] whitespace-normal [overflow-wrap:anywhere] text-fm-fg-muted">{transaction.description || transaction.bandName || "—"}</TableCell>
                <TableCell className={`text-right whitespace-nowrap tabular-nums font-semibold ${transaction.type === "income" ? "text-fm-good" : transaction.type === "expense" ? "text-fm-bad" : "text-foreground"}`}>
                  {transaction.type === "income" ? "+" : transaction.type === "expense" ? "-" : ""}{formatMoney(transaction.amount, transaction.currencyCode || currencyCode, 2)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {filtered.length > limit && <div className="mt-2 text-center"><Button variant="outline" size="sm" onClick={() => setLimit((current) => current + 25)}>Show more loaded transactions ({filtered.length - limit} remaining)</Button></div>}
      </CardContent>
    </Card>
  );
};
