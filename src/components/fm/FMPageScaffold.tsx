import { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { FMKpiBar, type KpiItem } from "./FMKpiBar";
import { cn } from "@/lib/utils";

export const FMPageScaffold = ({
  title,
  subtitle,
  eyebrow,
  icon,
  backTo,
  backLabel,
  headerActions,
  kpis,
  children,
  className,
  nextAction,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  icon?: LucideIcon;
  backTo?: string;
  backLabel?: string;
  headerActions?: ReactNode;
  kpis?: KpiItem[];
  children: ReactNode;
  className?: string;
  nextAction?: ReactNode;
}) => (
  <div className={cn("flex min-w-0 flex-col gap-4", className)}>
    <PageHeader
      title={title}
      subtitle={subtitle}
      eyebrow={eyebrow}
      icon={icon}
      backTo={backTo}
      backLabel={backLabel}
      actions={headerActions}
    />
    {kpis && kpis.length > 0 && <FMKpiBar items={kpis} />}
    {nextAction}
    <div className="flex min-w-0 flex-col gap-4">{children}</div>
  </div>
);

export default FMPageScaffold;
