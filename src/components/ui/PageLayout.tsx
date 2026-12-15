import { cn } from "@/lib/utils";

interface PageLayoutProps {
  children: React.ReactNode;
  /** Retained for API compat; ignored — every page is full-width on desktop. */
  wide?: boolean;
  className?: string;
}

/**
 * Desktop-only page wrapper. Uses the full FM-shell content width with light
 * horizontal padding.
 */
export const PageLayout = ({ children, className }: PageLayoutProps) => {
  return (
    <div className={cn("min-w-0 max-w-full w-full px-2 py-3 sm:px-3 lg:px-4 space-y-3 sm:space-y-4", className)}>
      {children}
    </div>
  );
};
