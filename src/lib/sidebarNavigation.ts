import { uiV2Class } from "@/config/uiV2";
import { mostSpecificNavigationPath } from "@/config/fmNavigation";

// Only aliases with verified redirects to the same destination are grouped.
// Query-dependent routes and distinct workflows remain separate.
const redirectTargets: Record<string, string> = {
  ...(uiV2Class ? {
    "/band/rehearsals": "/rehearsals",
    "/band/setlists": "/setlists",
    "/band/gigs": "/gigs",
    "/band/tours": "/tour-manager",
    "/music/songwriting": "/songwriting",
    "/world/travel": "/travel",
    "/world/cities": "/cities",
    "/world/venues": "/venues",
    "/world/events": "/major-events",
    "/business/labels": "/labels",
    "/business/advertising": "/pr",
    "/career/awards": "/awards",
    "/public-relations": "/pr",
    "/social/twaater": "/twaater",
  } : {}),
  "/music/songs": "/song-manager",
  "/music/practice": "/stage-practice",
  "/music/recording": "/recording-studio",
  "/music/releases": "/release-manager",
};

export const sidebarDestinationKey = (path: string) => redirectTargets[path] ?? path;

export const GLOBAL_SIDEBAR_DESTINATIONS = ["/home", "/schedule", "/inbox", "/version-history"];

type Item = { path: string; active: boolean };
type Group<T extends Item> = { label: string; items: T[] };

export function compactSidebarGroups<T extends Item>(
  groups: Group<T>[],
  rootPath: string,
  pathname: string,
): Group<T>[] {
  const seen = new Set([...GLOBAL_SIDEBAR_DESTINATIONS, rootPath].map(sidebarDestinationKey));
  if (uiV2Class && rootPath === "/home") seen.delete("/schedule");
  const compact = groups.map(group => ({
    ...group,
    items: group.items.filter(item => {
      const key = sidebarDestinationKey(item.path);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
  })).filter(group => group.items.length > 0);
  const candidates = compact.flatMap(group => group.items.map(item => sidebarDestinationKey(item.path)));
  const active = mostSpecificNavigationPath(sidebarDestinationKey(pathname), candidates);
  return compact.map(group => ({
    ...group,
    items: group.items.map(item => ({
      ...item,
      active: active !== undefined && sidebarDestinationKey(item.path) === active,
    })),
  }));
}
