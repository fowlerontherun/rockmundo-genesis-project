import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function NextAction({ title, description, to, label }: {
  title: string;
  description?: ReactNode;
  to: string;
  label: string;
}) {
  return (
    <section className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <Button asChild size="sm" className="max-w-full whitespace-normal">
        <Link to={to}>{label}<ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" /></Link>
      </Button>
    </section>
  );
}
