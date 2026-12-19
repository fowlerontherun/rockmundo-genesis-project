import type { ElementType, ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { cn } from "@/lib/utils";

/**
 * Inner section menu that remembers its open section in the address under its own
 * parameter, so a reload or shared link returns to the same place.
 */
export function SectionTabs({ param, defaultTab, tabs, className, children }: { param: string; defaultTab: string; tabs: readonly string[]; className?: string; children: ReactNode }) {
  const [tab, setTab] = useSectionTab(defaultTab, tabs, param);
  return <Tabs value={tab} onValueChange={setTab} className={className}>{children}</Tabs>;
}

/** Compact inner menu: one scrolling row of full-height touch targets that never squashes labels. */
export function SectionTabsList({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <TabsList aria-label={label} className={cn("flex h-auto w-full max-w-full flex-nowrap items-stretch justify-start gap-1 overflow-x-auto rounded-xl border border-border bg-muted/40 p-1 scrollbar-hide", className)}>{children}</TabsList>;
}

export function SectionTab({ tab, title, icon: Icon, count, disabled }: { tab: string; title: ReactNode; icon?: ElementType; count?: ReactNode; disabled?: boolean }) {
  return <TabsTrigger value={tab} disabled={disabled} className="my-0 min-h-11 shrink-0 grow gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs sm:text-sm">
    {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
    <span>{title}</span>
    {count != null && <span className="rounded-full bg-background/70 px-1.5 text-[11px] font-semibold tabular-nums text-foreground">{count}</span>}
  </TabsTrigger>;
}
