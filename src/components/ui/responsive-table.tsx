import { uiV2Class } from "@/config/uiV2";
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Keeps tables within their parent and applies mobile-friendly text sizing.
 * Shared Table already supplies its own scroll container; raw tables use this wrapper.
 */
export function ResponsiveTable({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role={uiV2Class ? "region" : undefined}
      aria-label={uiV2Class ? "Scrollable table" : undefined}
      tabIndex={uiV2Class ? 0 : undefined}
      className={cn(
        "min-w-0 max-w-full w-full overflow-x-auto",
        "[&_table]:min-w-[480px] [&_table]:text-xs md:[&_table]:text-sm",
        "[&>div]:min-w-0 [&>div]:max-w-full",
        "[&_th]:px-2 [&_td]:px-2 md:[&_th]:px-4 md:[&_td]:px-4",
        "[&_th]:py-2 [&_td]:py-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
