import { uiV2Class } from "@/config/uiV2";
import { ReactNode } from "react";
import { Search, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";

/**
 * FM24-style filter bar — a compact 32px strip with optional search input,
 * pill-style filter buttons, and a right-aligned slot for extra controls.
 *
 * Designed to sit immediately above a `Table` / `DataTable`.
 */

export type FilterPill<V extends string = string> = {
  value: V;
  label: ReactNode;
  /** Optional count badge, shown after the label. */
  count?: number;
};

interface FMFilterBarProps<V extends string> {
  /** Search input value (controlled). Omit to hide the search box. */
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;

  /** Pill-style filter selector (single-value). */
  pills?: FilterPill<V>[];
  activePill?: V;
  onPillChange?: (value: V) => void;

  /** Optional right-aligned slot (e.g. sort dropdown, export button). */
  right?: ReactNode;

  /** Optional left-aligned label slot. */
  label?: ReactNode;

  className?: string;
}

export function FMFilterBar<V extends string = string>({
  search,
  onSearchChange,
  searchPlaceholder,
  pills,
  activePill,
  onPillChange,
  right,
  label,
  className,
}: FMFilterBarProps<V>) {
  const { t } = useTranslation();
  const hasSearch = typeof search === "string" && !!onSearchChange;
  const resolvedSearchPlaceholder = searchPlaceholder ?? `${t('common.search', 'Search')}…`;

  return (
    <div
      className={cn(
        "flex items-center gap-2 min-h-10 p-1.5 bg-fm-panel border border-fm-border rounded-[10px] text-[12px] flex-wrap",
        uiV2Class && "min-w-0 max-w-full",
        className,
      )}
    >
      {label && (
        <span className="px-1.5 text-[11px] text-fm-fg-muted">
          {label}
        </span>
      )}

      {hasSearch && (
        <div className="relative flex items-center flex-1 min-w-[min(100%,180px)]">
          <Search className="absolute left-2.5 h-3.5 w-3.5 text-fm-fg-muted pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange!(e.target.value)}
            placeholder={resolvedSearchPlaceholder}
            aria-label={resolvedSearchPlaceholder}
            className={cn(
              "min-h-10 w-full pl-8 pr-10 bg-fm-panel-2 border border-fm-border rounded-[7px]",
              "text-[12px] text-fm-fg placeholder:text-fm-fg-muted",
              uiV2Class && "min-h-11 min-w-0 text-base md:text-xs",
              "focus:outline-none focus:border-fm-accent",
            )}
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange!("")}
              className={cn("absolute right-1 grid h-8 w-8 place-items-center rounded-md text-fm-fg-muted hover:text-fm-fg focus-visible:ring-2 focus-visible:ring-fm-accent", uiV2Class && "min-h-11 min-w-11")}
              aria-label={`${t('common.clear', 'Clear')} ${t('common.search', 'search')}`}
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {pills && pills.length > 0 && (
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {pills.map((p) => {
            const active = p.value === activePill;
            return (
              <button
                key={p.value}
                type="button"
                aria-pressed={active}
                onClick={() => onPillChange?.(p.value)}
                className={cn(
                  "min-h-9 px-3 inline-flex items-center gap-1.5 rounded-[7px] text-[12px] font-medium tracking-tight transition-colors",
                  uiV2Class && "min-h-11 max-w-full whitespace-normal [overflow-wrap:anywhere]",
                  active
                    ? "bg-fm-accent/15 text-fm-accent"
                    : "text-fm-fg-muted hover:text-fm-fg hover:bg-fm-panel-2",
                )}
              >
                <span>{p.label}</span>
                {typeof p.count === "number" && (
                  <span
                    className={cn(
                      "tabular-nums text-[11px] px-1.5 rounded-[5px]",
                      active ? "bg-fm-accent/25 text-fm-accent" : "bg-fm-panel-2 text-fm-fg-muted",
                    )}
                  >
                    {p.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {right && <div className="ml-auto flex min-w-0 flex-wrap items-center gap-1.5">{right}</div>}
    </div>
  );
}

export default FMFilterBar;
