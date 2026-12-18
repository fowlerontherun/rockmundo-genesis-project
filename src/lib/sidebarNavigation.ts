import { mostSpecificNavigationPath } from "@/config/fmNavigation";

// Only aliases with verified redirects to the same destination are grouped.
// Query-dependent routes and distinct workflows remain separate.
const redirectTargets: Record<string, string> = {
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
