import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, type LucideIcon } from "lucide-react";
import PanelCard from "./PanelCard";

export function LinkedPanel({
  title,
  icon: Icon,
  to,
  children,
}: {
  title: string;
  icon: LucideIcon;
  to: string;
  children: ReactNode;
}) {
  return (
    <PanelCard
      className="min-w-0"
      bodyClassName="grid gap-1.5 text-xs text-muted-foreground [overflow-wrap:anywhere]"
      title={
        <Link to={to} className="flex items-center gap-2 hover:text-primary">
          <Icon size={15} className="text-primary" />
          {title}
          <ChevronRight size={14} />
        </Link>
      }
    >
      {children}
    </PanelCard>
  );
}
