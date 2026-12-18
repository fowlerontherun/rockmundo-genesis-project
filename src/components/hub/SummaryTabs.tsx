import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export function SummaryTabsList({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <TabsList aria-label={label} className={cn("grid h-auto min-w-0 grid-cols-1 items-stretch gap-2 overflow-visible rounded-none border-0 p-0 sm:grid-cols-2", className)}>{children}</TabsList>;
}

export function SummaryTab({ tab, title, icon: Icon, value, description }: { tab: string; title: string; icon: LucideIcon; value?: ReactNode; description?: ReactNode }) {
  return <TabsTrigger value={tab} className="my-0 flex min-h-16 min-w-0 w-full flex-col items-stretch justify-center gap-1.5 whitespace-normal rounded-xl border bg-card p-3 text-left text-card-foreground focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=active]:border-primary/60 data-[state=active]:bg-primary/10">
    <span className="flex min-w-0 items-center gap-2 text-sm font-medium"><Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span className="min-w-0 [overflow-wrap:anywhere]">{title}</span></span>
    {value != null && <span className="text-xl font-semibold tabular-nums [overflow-wrap:anywhere]">{value}</span>}
    {description != null && <span className="text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]">{description}</span>}
  </TabsTrigger>;
}
