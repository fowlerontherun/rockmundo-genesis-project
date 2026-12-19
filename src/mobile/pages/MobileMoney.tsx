import { ArrowDownLeft, ArrowLeft, ArrowUpRight, RefreshCw, Wallet } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useFinancialHistory } from "@/hooks/useFinancialHistory";
import { EmptyState } from "../components/EmptyState";
import { SkeletonCard } from "../components/SkeletonCard";
import { MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader } from "../components/MobilePrimitives";
import { COMPANION_LEDGER_LIMIT, formatCompanionMoney, ledgerCategoryLabel, summariseLedgerWeek, type CompanionLedgerEntry } from "../money/mobileMoney";

const when = (value: string) => new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function MobileMoney() {
  const navigate = useNavigate();
  const { profileId, isLoading: isProfileLoading } = useActiveProfile();
  const history = useFinancialHistory(COMPANION_LEDGER_LIMIT);
  const account = history.data?.account;
  const currency = account?.default_currency_code ?? "USD";
  const entries = (history.data?.transactions ?? []) as CompanionLedgerEntry[];
  const week = summariseLedgerWeek(entries, new Date());
  const money = (value: number | null | undefined) => formatCompanionMoney(value, currency);
  const minimum = week.complete ? "" : "At least ";

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to mobile home" onClick={() => navigate("/mobile")}><ArrowLeft className="h-4 w-4" /></Button>
      <div className="min-w-0 flex-1"><MobileSectionHeader eyebrow="Mobile Companion" title="Money" description="Your character's cash and recent earnings and spending." /></div>
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Refresh money" disabled={!profileId || history.isFetching} onClick={() => void history.refetch()}><RefreshCw className="h-4 w-4" /></Button>
    </div>

    {isProfileLoading || (profileId && history.isLoading) ? <><SkeletonCard /><SkeletonCard lines={4} /></> : !profileId ?
      <MobileSectionCard title="Choose a character"><EmptyState title="No active character" message="Select a character to see their money here." /></MobileSectionCard> : history.isError || !account ?
      <MobileErrorState message="Your money could not be loaded. Try again before assuming your balance has changed." onRetry={() => void history.refetch()} /> : <>
      <MobileSectionCard title="Cash available" subtitle="Money this character can spend right now.">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Wallet className="h-5 w-5" aria-hidden /></span>
          <p className="min-w-0 text-3xl font-bold tabular-nums [overflow-wrap:anywhere]" data-testid="mobile-money-available">{money(account.availableBalance)}</p>
        </div>
        {account.reservedBalance > 0 && <p className="mt-2 text-xs text-muted-foreground">{money(account.reservedBalance)} more is held for pending payments ({money(account.currentBalance)} in total).</p>}
      </MobileSectionCard>

      <MobileSectionCard title="Last 7 days" subtitle={week.complete ? `${week.entries} recorded ${week.entries === 1 ? "entry" : "entries"}.` : `Only your latest ${COMPANION_LEDGER_LIMIT} entries are loaded, so these totals are a minimum.`}>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-base font-bold tabular-nums text-emerald-400 [overflow-wrap:anywhere]">{minimum}{money(week.moneyIn)}</p><p className="text-[11px] text-muted-foreground">Money in</p></div>
          <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-base font-bold tabular-nums text-destructive [overflow-wrap:anywhere]">{minimum}{money(week.moneyOut)}</p><p className="text-[11px] text-muted-foreground">Money out</p></div>
          <div className="rounded-xl bg-muted/40 p-3 text-center"><p className="text-base font-bold tabular-nums [overflow-wrap:anywhere]">{week.net < 0 ? "−" : week.net > 0 ? "+" : ""}{money(Math.abs(week.net))}</p><p className="text-[11px] text-muted-foreground">{week.complete ? "Net" : "Net so far"}</p></div>
        </div>
      </MobileSectionCard>

      <MobileSectionCard title="Recent activity" subtitle={`Your latest ${Math.min(entries.length, COMPANION_LEDGER_LIMIT)} recorded ${entries.length === 1 ? "entry" : "entries"}, newest first.`}>
        {!entries.length ? <EmptyState title="No money activity yet" message="Gig payments, travel costs and other entries will appear here." /> :
          <ul className="space-y-2" aria-label="Recent money activity">{entries.map((entry) => {
            const incoming = entry.moneyIn > 0;
            return <li key={entry.id} className="flex items-start gap-3 rounded-xl border p-3">
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${incoming ? "bg-emerald-500/10 text-emerald-400" : "bg-destructive/10 text-destructive"}`}>{incoming ? <ArrowDownLeft className="h-4 w-4" aria-hidden /> : <ArrowUpRight className="h-4 w-4" aria-hidden />}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold [overflow-wrap:anywhere]">{entry.description?.trim() || ledgerCategoryLabel(entry.transaction_category)}</p>
                <p className="text-xs text-muted-foreground">{ledgerCategoryLabel(entry.transaction_category)} · {when(entry.created_at)}</p>
              </div>
              <p className={`shrink-0 text-sm font-bold tabular-nums ${incoming ? "text-emerald-400" : "text-destructive"}`}>{incoming ? "+" : "−"}{money(incoming ? entry.moneyIn : entry.moneyOut)}</p>
            </li>;
          })}</ul>}
      </MobileSectionCard>
    </>}
    <p className="px-2 text-xs text-muted-foreground">To spend, transfer or manage band money, use the full desktop game.</p>
  </MobilePageShell>;
}
