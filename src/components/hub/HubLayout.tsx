import { ReactNode, useId } from "react";
import { Link, matchPath, useLocation } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { ChevronRight, Home } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PageEmptyState, PageErrorState, PageLoadingState } from "@/components/ui/page-state";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/utils";

export type HubNavigationItem = {
  id: string;
  label: string;
  path: string;
  icon?: LucideIcon;
  description?: string;
  matchPaths?: string[];
  mobileVisible?: boolean;
  badge?: ReactNode;
};

export type HubBreadcrumbItem = {
  label: string;
  path?: string;
};

export type HubAction = {
  label: string;
  path: string;
  icon?: LucideIcon;
  variant?: "default" | "outline" | "secondary" | "ghost";
  ariaLabel?: string;
};

export type HubLayoutState =
  | { type: "loading"; title?: string; description?: string }
  | { type: "error"; title?: string; description?: string; onRetry?: () => void }
  | { type: "empty"; title?: string; description?: string; action?: ReactNode };

export type HubLayoutProps = {
  title: string;
  description?: string;
  icon?: LucideIcon;
  overviewPath: string;
  navigation: HubNavigationItem[];
  children: ReactNode;
  actions?: HubAction[];
  breadcrumbs?: HubBreadcrumbItem[];
  status?: ReactNode;
  state?: HubLayoutState;
  className?: string;
  contentClassName?: string;
  navigationLabel?: string;
};

const splitPathAndSearch = (path: string) => {
  const [withoutHash, hash = ""] = path.split("#", 2);
  const [pathname, search = ""] = withoutHash.split("?", 2);
  const normalisedPathname = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return { pathname: normalisedPathname, search, hash };
};

const searchContains = (currentSearch: string, expectedSearch: string) => {
  if (!expectedSearch) return true;

  const current = new URLSearchParams(currentSearch);
  const expected = new URLSearchParams(expectedSearch);

  for (const [key, value] of expected.entries()) {
    if (current.get(key) !== value) return false;
  }

  return true;
};

function hubMatchScore(locationPath: string, item: HubNavigationItem): number {
  const current = splitPathAndSearch(locationPath);
  const paths = [item.path, ...(item.matchPaths ?? [])].map(splitPathAndSearch);
  return paths.reduce((best, path) => {
    if (!searchContains(current.search, path.search)) return best;
    if (path.hash && current.hash !== path.hash) return best;
    const exact = Boolean(matchPath({ path: path.pathname, end: true }, current.pathname));
    if (!exact && !matchPath({ path: `${path.pathname}/*`, end: true }, current.pathname)) return best;
    const depth = path.pathname.split("/").filter(Boolean).length;
    const literalDepth = path.pathname.split("/").filter(segment => segment && !segment.startsWith(":") && segment !== "*").length;
    const score = depth * 1000 + literalDepth * 10 + (exact ? 100000 : 0) + (path.search ? 1 : 0) + (path.hash ? 1 : 0);
    return Math.max(best, score);
  }, -1);
}
export const isHubNavigationItemActive = (locationPath: string, item: HubNavigationItem) =>
  hubMatchScore(locationPath, item) >= 0;

export function selectHubNavigationItem(locationPath: string, navigation: HubNavigationItem[]) {
  let best: HubNavigationItem | undefined;
  let score = -1;
  for (const item of navigation) {
    const next = hubMatchScore(locationPath, item);
    if (next > score) { best = item; score = next; }
  }
  return best;
}

const HubBreadcrumbs = ({ items }: { items: HubBreadcrumbItem[] }) => {
  if (!items.length) return null;

  return (
    <nav aria-label="Hub breadcrumb" className="flex min-w-0 items-center gap-1 overflow-x-auto text-xs text-muted-foreground">
      <Link to="/home" aria-label="Home" className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Home className="h-3.5 w-3.5" aria-hidden />
      </Link>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        const content = <span className="truncate max-w-[12rem]">{item.label}</span>;
        return (
          <span key={`${item.label}-${index}`} className="inline-flex min-w-0 items-center gap-1">
            <ChevronRight className="h-3 w-3 shrink-0 opacity-50" aria-hidden />
            {item.path && !isLast ? (
              <Link to={item.path} className="inline-flex min-w-0 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {content}
              </Link>
            ) : (
              <span aria-current={isLast ? "page" : undefined} className={cn("inline-flex min-w-0", isLast && "font-medium text-foreground")}>
                {content}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
};

export function HubLayout({
  title,
  description,
  icon,
  overviewPath,
  navigation,
  children,
  actions = [],
  breadcrumbs,
  status,
  state,
  className,
  contentClassName,
  navigationLabel,
}: HubLayoutProps) {
  const { pathname, search, hash } = useLocation();
  const currentPath = `${pathname}${search}${hash}`;
  const titleId = useId();
  const activeItem = selectHubNavigationItem(currentPath, navigation);
  // Keep overview, the most common destinations and the current page visible.
  const primaryItems = navigation.filter((item, index) => index < 4 || item.id === activeItem?.id);
  const overflowItems = navigation.filter(item => !primaryItems.includes(item));
  const mobileOverflowCount = overflowItems.filter(item => item.mobileVisible !== false).length;
  const logicalBreadcrumbs = breadcrumbs ?? [
    { label: title, path: overviewPath },
    ...(activeItem && activeItem.path !== overviewPath ? [{ label: activeItem.label }] : []),
  ];

  const headerActions = actions.length ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {actions.map((action) => {
        const Icon = action.icon;
        const actionTarget = splitPathAndSearch(action.path);
        const isSamePageAction = actionTarget.pathname === splitPathAndSearch(currentPath).pathname;
        return (
          <Button key={action.path} asChild size="sm" variant={action.variant ?? "outline"} aria-label={action.ariaLabel ?? action.label}>
            <Link
              to={action.path}
              onClick={() => {
                if (isSamePageAction && typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("rockmundo:hub-action", {
                    detail: { label: action.label, path: action.path },
                  }));
                }
              }}
            >
              {Icon && <Icon className="mr-1.5 h-4 w-4" aria-hidden />}
              {action.label}
            </Link>
          </Button>
        );
      })}
    </div>
  ) : undefined;

  const stateContent = state?.type === "loading" ? (
    <PageLoadingState title={state.title ?? `Loading ${title}`} description={state.description} />
  ) : state?.type === "error" ? (
    <PageErrorState title={state.title ?? `${title} could not be loaded`} description={state.description} onRetry={state.onRetry} />
  ) : state?.type === "empty" ? (
    <PageEmptyState title={state.title ?? `No ${title} content`} description={state.description} action={state.action} />
  ) : null;

  return (
    <section className={cn("mx-auto flex w-full max-w-[1600px] flex-col gap-4", className)} aria-labelledby={titleId}>
      <HubBreadcrumbs items={logicalBreadcrumbs} />
      <PageHeader titleId={titleId} title={title} subtitle={description} icon={icon} actions={headerActions} />
      {status ? <div aria-label={`${title} summary`}>{status}</div> : null}
      <nav aria-label={navigationLabel ?? `${title} pages`} className="rounded-xl border bg-card/70 p-1 shadow-sm">
        <div className="flex gap-1 overflow-x-auto fm-scrollbar-thin">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeItem?.id;
            return (
              <Button key={item.id} asChild variant={active ? "secondary" : "ghost"} size="sm" className={cn("h-10 shrink-0 justify-start gap-2", item.mobileVisible === false && !active && "hidden md:inline-flex")} aria-current={active ? "page" : undefined}>
                <Link to={item.path} aria-label={item.description ? `${item.label}: ${item.description}` : item.label}>
                  {Icon && <Icon className="h-4 w-4" aria-hidden />}
                  <span>{item.label}</span>
                  {item.badge}
                </Link>
              </Button>
            );
          })}
        </div>
        {overflowItems.length > 0 && (
          <details key={currentPath} className={cn("border-t border-border/50 px-2 py-1", mobileOverflowCount === 0 && "hidden md:block")}>
            <summary className="cursor-pointer rounded-md px-2 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">More sections <span className="md:hidden">({mobileOverflowCount})</span><span className="hidden md:inline">({overflowItems.length})</span></summary>
            <div className="grid gap-1 pb-2 sm:grid-cols-2 lg:grid-cols-3">
              {overflowItems.map(item => {
                const Icon = item.icon;
                return <Button key={item.id} asChild variant="ghost" size="sm" className={cn("h-auto min-h-10 justify-start gap-2 whitespace-normal text-left", item.mobileVisible === false && "hidden md:inline-flex")}>
                  <Link to={item.path} aria-label={item.description ? `${item.label}: ${item.description}` : item.label}>
                    {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden />}
                    <span>{item.label}</span>{item.badge}
                  </Link>
                </Button>;
              })}
            </div>
          </details>
        )}
      </nav>
      <div className={cn("min-w-0 space-y-4", contentClassName)} aria-busy={state?.type === "loading" ? true : undefined}>
        {stateContent ?? children}
      </div>
    </section>
  );
}

export default HubLayout;
