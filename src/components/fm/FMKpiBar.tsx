import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type KpiItem = {
  label: string;
  value: ReactNode;
  delta?: string | number;
  tone?: "good" | "warn" | "bad" | "neutral";
  icon?: React.ElementType;
};

const toneClass = {
  good: "text-fm-good",
  warn: "text-fm-warn",
  bad: "text-fm-bad",
  neutral: "text-fm-fg",
};

export const FMKpiBar = ({ items, className }: { items: KpiItem[]; className?: string }) => (
  <div
    className={cn(
      "grid min-w-0 gap-2 sm:gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]",
      className,
    )}
    role="list"
  >
    {items.map((it, i) => {
      const Icon = it.icon;
      return (
        <div
          key={i}
          role="listitem"
          className="rounded-xl border border-fm-border/70 bg-fm-panel px-3 py-2.5 sm:px-3.5 sm:py-3 min-w-0 flex flex-col justify-center"
        >
          <div className="flex items-center gap-1.5 text-[11px] text-fm-fg-muted">
            {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
            <span className="[overflow-wrap:anywhere] min-w-0">{it.label}</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-1.5 mt-1 min-w-0">
            <span
              className={cn(
                "text-[20px] font-medium tabular-nums leading-tight tracking-tight break-words min-w-0",
                toneClass[it.tone ?? "neutral"],
              )}
            >
              {it.value}
            </span>
            {it.delta !== undefined && it.delta !== "" && (
              <span
                className={cn(
                  "text-[11px] tabular-nums min-w-0 [overflow-wrap:anywhere]",
                  String(it.delta).startsWith("-") ? "text-fm-bad" : "text-fm-good",
                )}
              >
                {it.delta}
              </span>
            )}
          </div>
        </div>
      );
    })}
  </div>
);

export default FMKpiBar;
