import type { ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export function DetailDrawer({ open, onOpenChange, title, description, children, returnFocus }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  returnFocus?: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg" onCloseAutoFocus={returnFocus ? (event) => { event.preventDefault(); returnFocus(); } : undefined}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {open && <div className="mt-6 space-y-4">{children}</div>}
      </SheetContent>
    </Sheet>
  );
}

export function DetailMetricList({ metrics }: { metrics: { label: string; value: ReactNode }[] }) {
  return <dl className="divide-y rounded-lg border bg-card px-4">
    {metrics.map(({ label, value }) => <div key={label} className="flex items-start justify-between gap-4 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium tabular-nums">{value ?? "Unavailable"}</dd>
    </div>)}
  </dl>;
}
