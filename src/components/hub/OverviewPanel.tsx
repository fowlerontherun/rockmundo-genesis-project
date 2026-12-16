import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

type OverviewPanelProps = {
  title: string;
  value?: ReactNode;
  description?: ReactNode;
  icon: LucideIcon;
  tone?: "default" | "attention";
} & ({ to: string; onClick?: never } | { to?: never; onClick: () => void });

export function OverviewPanel({ title, value, description, icon: Icon, tone = "default", to, onClick }: OverviewPanelProps) {
  const className = cn("group flex min-h-28 min-w-0 flex-col gap-2 rounded-xl border bg-card p-4 text-left text-card-foreground transition-colors hover:border-primary/50 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background", tone === "attention" && "border-amber-500/50");
  const content = <>
    <span className="flex items-center gap-2 text-sm font-medium">
      <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1">{title}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </span>
    {value != null && <span className="break-words text-xl font-semibold tabular-nums">{value}</span>}
    {description != null && <span className="text-xs text-muted-foreground">{description}</span>}
  </>;
  return to !== undefined ? <Link to={to} className={className}>{content}</Link> : <button type="button" className={className} onClick={onClick}>{content}</button>;
}

export function OverviewGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{children}</div>;
}
