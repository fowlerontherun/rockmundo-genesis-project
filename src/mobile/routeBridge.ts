import { matchPath } from "react-router-dom";

export const mobileRouteBridge: Array<[pattern: string, target: string]> = [
  ["/home", "/mobile"], ["/dashboard", "/mobile"], ["/schedule", "/mobile"], ["/schedule/*", "/mobile"],
  ["/booking/education", "/mobile/education"],
  ["/booking/*", "/mobile?view=book"],
  ["/inbox", "/mobile/inbox"],
  ["/song-manager", "/mobile/songs"], ["/music/songs", "/mobile/songs"],
  ["/social/chat", "/mobile/chat"], ["/chat", "/mobile/chat"],
  ["/education", "/mobile/education"],
  ["/skills", "/mobile/progression"], ["/character/skills", "/mobile/progression"], ["/progression", "/mobile/progression"],
];
const isPublicMobileSafePath = (pathname: string) => pathname === "/" || pathname === "/auth" || pathname === "/about" || Boolean(matchPath({ path: "/song/:songId", end: true }, pathname));
// A narrower companion screen cannot substitute for booking, wider charts, or editor actions.
const preserveFullGamePaths = [
  "/travel", "/world/travel", "/booking/songwriting", "/songwriting", "/music/songwriting",
  "/music/charts", "/competitive-charts", "/career/charts", "/country-charts", "/christmas-charts", "/song-rankings",
];
const isSongLibraryPath = (pathname: string) => ["/song-manager", "/music/songs"]
  .some((path) => Boolean(matchPath({ path, end: true }, pathname)));

export function getMobileBridgeTarget(pathname: string, fallbackToToday = true): string | null {
  if (preserveFullGamePaths.some((path) => matchPath({ path, end: true }, pathname))) return null;
  if (pathname.startsWith("/mobile") || isPublicMobileSafePath(pathname)) return null;
  if (pathname === "/world/festivals" || pathname === "/festivals") return "/mobile/festivals";
  const festival = matchPath({ path: "/world/festivals/:festivalCompanyIdentifier", end: true }, pathname);
  if (festival?.params.festivalCompanyIdentifier) {
    return `/mobile/festivals/${encodeURIComponent(festival.params.festivalCompanyIdentifier)}`;
  }
  // Keep university detail routes reachable in the companion with the same ID.
  if (matchPath({ path: "/university/:id", end: true }, pathname)) return `/mobile${pathname}`;
  const hit = mobileRouteBridge.find(([pattern]) => matchPath({ path: pattern, end: true }, pathname));
  return hit ? hit[1] : fallbackToToday ? "/mobile" : null;
}

/** Keep incoming filters and deep links while retaining bridge defaults, such as view=book. */
export function getMobileBridgeHref({ pathname, search, hash }: { pathname: string; search: string; hash: string }, fallbackToToday = true): string | null {
  // A handoff for the plain library must not drop a desktop editor selection or anchor.
  if (isSongLibraryPath(pathname) && (search || hash)) return null;
  const target = getMobileBridgeTarget(pathname, fallbackToToday);
  if (!target || target === pathname) return null;
  const incomingQuery = search && target.includes("?") ? `&${search.slice(1)}` : search;
  return `${target}${incomingQuery}${hash}`;
}
