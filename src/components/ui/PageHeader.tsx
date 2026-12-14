import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface PageHeaderProps {
  title: string;
  titleId?: string;
  subtitle?: string;
  eyebrow?: string;
  icon?: LucideIcon;
  backTo?: string;
  backLabel?: string;
  actions?: React.ReactNode;
  className?: string;
}

export const PageHeader = ({
  title,
  titleId,
  subtitle,
  eyebrow,
  icon: Icon,
  backTo,
  backLabel,
  actions,
  className,
}: PageHeaderProps) => {
  const navigate = useNavigate();

  return (
    <header className={cn("rm-page-heading flex flex-col gap-3 border-b border-fm-border/60 pb-4", className)}>
      {/* Breadcrumb row (spec §2.1) — back · section · description */}
      {(backTo || eyebrow) && <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-fm-fg-muted">
        {backTo && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(backTo)}
            className="min-h-9 px-2 gap-1 text-fm-fg-muted hover:text-fm-fg -ml-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="text-xs">{backLabel || "Back"}</span>
          </Button>
        )}
        {eyebrow && (
          <span className="text-fm-accent font-medium">{eyebrow}</span>
        )}
      </div>}

      {/* Title row — icon chip + h1 left, single primary action right */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {Icon && (
            <div
              className="h-11 w-11 grid place-items-center rounded-xl bg-fm-accent/10 text-fm-accent shrink-0"
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            </div>
          )}
          <h1 id={titleId} className="text-2xl sm:text-3xl font-semibold tracking-tight text-fm-fg break-words leading-tight font-display">
            {title}
          </h1>
        </div>
        {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {subtitle && <p className="max-w-3xl text-sm leading-relaxed text-fm-fg-muted break-words">{subtitle}</p>}
    </header>
  );
};
