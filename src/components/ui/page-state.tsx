import type { ReactNode } from "react";
import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type PageStateProps = {
  title: string;
  description?: ReactNode;
  className?: string;
  action?: ReactNode;
};

export function PageLoadingState({ title = "Loading", description = "Getting everything ready...", className }: Partial<PageStateProps>) {
  return (
    <Card className={cn("overflow-hidden", className)} role="status" aria-live="polite" aria-busy="true">
      <CardContent className="min-w-0 space-y-4 p-4 sm:space-y-5 sm:p-6">
        <div className="flex min-w-0 items-center gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 shrink-0 animate-spin motion-reduce:animate-none text-primary" aria-hidden="true" />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="font-medium text-foreground">{title}</p>
            {description && <div className="text-sm">{description}</div>}
          </div>
        </div>
        <div aria-hidden="true" className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Skeleton className="h-16 rounded-lg sm:h-24" />
          <Skeleton className="h-16 rounded-lg sm:h-24" />
          <Skeleton className="h-16 rounded-lg sm:h-24" />
        </div>
        <div aria-hidden="true" className="space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      </CardContent>
    </Card>
  );
}

export function PageEmptyState({ title, description, className, action }: PageStateProps) {
  return (
    <Card className={className}>
      <CardContent className="flex min-w-0 flex-col items-center justify-center gap-3 px-4 py-8 text-center sm:py-12">
        <Inbox className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 max-w-full space-y-1 [overflow-wrap:anywhere]">
          <p className="font-medium">{title}</p>
          {description && <div className="max-w-md text-sm text-muted-foreground">{description}</div>}
        </div>
        {action}
      </CardContent>
    </Card>
  );
}

type PageErrorStateProps = PageStateProps & {
  onRetry?: () => void;
  retryLabel?: string;
};

export function PageErrorState({
  title,
  description = "We could not load this information. Please try again.",
  className,
  action,
  onRetry,
  retryLabel = "Try again",
}: PageErrorStateProps) {
  return (
    <Alert variant="destructive" className={cn("bg-destructive/10", className)} role="alert">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="mt-2 flex flex-col gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">{description}</div>
        {(onRetry || action) && (
          <div className="flex flex-wrap gap-2">
            {onRetry && (
              <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={onRetry}>
                <RefreshCw className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                {retryLabel}
              </Button>
            )}
            {action}
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}
