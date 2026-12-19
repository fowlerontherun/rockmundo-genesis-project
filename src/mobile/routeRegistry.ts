import { matchPath } from "react-router-dom";

export type MobileDestination = "schedule" | "inbox" | "chat" | "progression" | "education" | "festivals";
export type MobileFallbackStatus = "dedicated" | "redirect" | "public";
export interface MobileRouteMeta {
  pattern: string; section: MobileDestination; bottomNav: MobileDestination; auth: "public" | "player"; shell: "mobile" | "none"; component: string; showActivityBar: boolean; showFab: boolean; fullscreenAllowed: boolean; fallbackStatus: MobileFallbackStatus; notes?: string;
}
const dedicated = (pattern: string, section: MobileDestination): MobileRouteMeta => ({ pattern, section, bottomNav: section, auth: "player", shell: "mobile", component: `Mobile${section}`, showActivityBar: true, showFab: true, fullscreenAllowed: false, fallbackStatus: "dedicated", notes: "Supported mobile companion feature." });
const festivalCompanion = (pattern: string): MobileRouteMeta => ({ ...dedicated(pattern, "festivals"), bottomNav: "schedule", component: "MobileFestivals", notes: "Read-only festival guide; purchases and check-in are desktop-only." });
export const mobileRouteRegistry: MobileRouteMeta[] = [
  dedicated("/mobile", "schedule"), dedicated("/mobile/inbox", "inbox"), dedicated("/mobile/chat", "chat"), dedicated("/mobile/progression", "progression"), dedicated("/mobile/education", "education"), dedicated("/mobile/university/:id", "education"), festivalCompanion("/mobile/festivals"), festivalCompanion("/mobile/festivals/:festivalCompanyIdentifier"),
  { ...dedicated("/mobile/conversation/:friendProfileId", "chat"), component: "MobileConversation" },
  { ...dedicated("/mobile/social-checkin", "chat"), component: "MobileSocialCheckin", notes: "Lightweight social overview and friendship responses; full relationship management stays on desktop." },
  { ...dedicated("/mobile/results", "schedule"), component: "MobileResults" },
  { ...dedicated("/mobile/band", "schedule"), component: "MobileBand", notes: "Read-only band and gig overview; management stays on desktop." },
  { ...dedicated("/mobile/gig-day", "schedule"), component: "MobileGigDay", notes: "Read-only show-day countdown, setlist and tour travel; local calendar reminder export." },
  { ...dedicated("/mobile/music-progress", "schedule"), component: "MobileMusicProgress", notes: "Character-scoped writing and recording progress with current-band release milestones; management stays on desktop." },
  { ...dedicated("/mobile/feedback", "schedule"), component: "MobileFeedback" },
  { ...dedicated("/mobile/share", "schedule"), component: "MobileShare" },
  { ...dedicated("/mobile/alerts", "schedule"), component: "MobileAlerts" },
  { ...dedicated("/mobile/money", "schedule"), component: "MobileMoney", notes: "Read-only character cash and recent ledger entries; spending and transfers stay on desktop." },
  { ...dedicated("/mobile/songs", "schedule"), component: "MobileSongs", notes: "Listen to recorded songs, save quick drafts and book writing sessions through the shared songwriting actions." },
  { ...dedicated("/mobile/health", "schedule"), component: "MobileHealth", notes: "Vitals and unresolved ailments; treatments stay on desktop." },
  { ...dedicated("/mobile/travel", "schedule"), component: "MobileTravel", notes: "Read-only location, trips and local shows; travel booking stays on desktop." },
  { ...dedicated("/mobile/charts", "schedule"), component: "MobileCharts", notes: "Read-only latest chart positions for the current band's songs." },
  { pattern: "/", section: "schedule", bottomNav: "schedule", auth: "public", shell: "none", component: "Landing", showActivityBar: false, showFab: false, fullscreenAllowed: true, fallbackStatus: "public" },
  { pattern: "/auth", section: "schedule", bottomNav: "schedule", auth: "public", shell: "none", component: "Auth", showActivityBar: false, showFab: false, fullscreenAllowed: true, fallbackStatus: "public" },
  { pattern: "/about", section: "schedule", bottomNav: "schedule", auth: "public", shell: "none", component: "About", showActivityBar: false, showFab: false, fullscreenAllowed: true, fallbackStatus: "public" },
];
export function getMobileRouteMeta(pathname: string): MobileRouteMeta | undefined { return mobileRouteRegistry.find((route) => matchPath({ path: route.pattern, end: true }, pathname)); }
export type CompanionNavSection = "schedule" | "music" | "career" | "social" | "more";
export function getCompanionNavSection(pathname: string): CompanionNavSection {
  const meta = getMobileRouteMeta(pathname);
  switch (meta?.component) {
    case "MobileMusicProgress":
    case "MobileBand":
    case "MobileGigDay":
    case "MobileCharts":
    case "MobileSongs":
    case "MobileResults": return "music";
    case "MobileMoney": return "career";
    case "MobileShare": return "social";
    case "MobileHealth":
    case "MobileTravel":
    case "MobileAlerts": return "schedule";
  }
  if (meta?.section === "education" || meta?.section === "progression") return "career";
  if (meta?.section === "chat" || meta?.section === "inbox") return "social";
  if (meta?.pattern === "/mobile") return "schedule";
  return "more";
}
export function getMobileDestination(pathname: string): MobileDestination { return getMobileRouteMeta(pathname)?.bottomNav ?? "schedule"; }
export function resolveCompanionPath(path?: string | null): string {
  if (!path) return "/mobile";
  const clean = path.split("?")[0].split("#")[0];
  if (clean === "/inbox" || clean === "/mobile/inbox") return "/mobile/inbox";
  if (clean === "/social/chat" || clean === "/chat" || clean === "/mobile/chat") return "/mobile/chat";
  if (clean === "/mobile/social-checkin") return clean;
  if (/^\/mobile\/conversation\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(clean)) return clean;
  if (["/mobile/results", "/mobile/band", "/mobile/gig-day", "/mobile/music-progress", "/mobile/feedback", "/mobile/share", "/mobile/alerts", "/mobile/money", "/mobile/charts", "/mobile/songs", "/mobile/health", "/mobile/travel"].includes(clean)) return clean;
  if (clean === "/skills" || clean === "/character/skills" || clean === "/progression" || clean === "/mobile/progression") return "/mobile/progression";
  if (clean === "/education" || clean === "/mobile/education" || clean === "/booking/education") return "/mobile/education";
  if (clean === "/world/festivals" || clean === "/mobile/festivals") return "/mobile/festivals";
  if (/^\/(?:world\/festivals|mobile\/festivals)\/[^/]+$/.test(clean)) return `/mobile/festivals/${clean.split("/").at(-1)}`;
  if (clean.startsWith("/university/")) return `/mobile${clean}`;
  if (clean.startsWith("/mobile/university/")) return clean;
  if (clean === "/schedule" || clean.startsWith("/schedule/") || clean.startsWith("/booking/") || clean === "/mobile") return "/mobile";
  return "/mobile";
}
export const mobileRouteAuditSummary = { authenticatedRoutesAudited: 22, unauthenticatedRoutesAudited: 3, dedicatedMobilePatterns: 22, containedFallbackPatterns: 0 };

/** Follow a notification's actual in-game route instead of silently routing every
 * unsupported action to the mobile schedule. Only internal absolute paths are valid. */
export function resolveNotificationActionPath(path?: string | null): string | null {
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(path)) return null;
  const clean = path.split(/[?#]/)[0];
  const suffix = path.slice(clean.length);
  const companion = resolveCompanionPath(clean);
  if (clean === "/mobile" || clean.startsWith("/mobile/")) {
    if (!getMobileRouteMeta(clean) || companion !== clean) return null;
    return clean + suffix;
  }
  if (companion !== "/mobile" || clean === "/schedule" || clean.startsWith("/schedule/") ) {
    return companion + suffix;
  }
  return path;
}
