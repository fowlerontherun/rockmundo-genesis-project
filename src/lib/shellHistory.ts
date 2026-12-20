import { resolveModuleForPath, type FMModule } from "@/config/fmNavigation";
import { isRecentEligiblePath, sanitizeInternalPath } from "./navigationProductivity";
import { isMayorOfficePath } from "@/config/mayorOfficeNavigation";

// Never replay checkout, role-specific or authentication URLs as module landing pages.
function restorable(mod: FMModule, href: string) {
  if (mod.id === "admin" || !href || !isRecentEligiblePath(href)) return null;
  const safe = sanitizeInternalPath(href);
  if (!safe || resolveModuleForPath(safe)?.id !== mod.id) return null;
  const { pathname, hash, searchParams } = new URL(href, "https://rockmundo.local");
  // Sanitization can strip sensitive query keys. Never replace a good entry
  // with a partial destination (especially a callback reduced to the hub).
  if (searchParams.toString() !== (safe.split("?")[1] ?? "")) return null;
  if (isMayorOfficePath(pathname) || /(?:checkout|receipt|success|subscribe|buy-character-slot)/i.test(pathname)) return null;
  return safe + (/^#[\w.-]+$/.test(hash) ? hash : "");
}

const key = (profile: string, mod: FMModule) => `rm-ui-v2:${profile}:${mod.id}`;

export function saveShellPage(profile: string | undefined, mod: FMModule, href: string) {
  if (!profile || href === mod.rootPath) return;
  const safe = restorable(mod, href);
  if (!safe) return;
  try { sessionStorage.setItem(key(profile, mod), safe); } catch { /* private browsing */ }
}

export function shellPage(profile: string | undefined, mod: FMModule) {
  if (!profile) return null;
  try { return restorable(mod, sessionStorage.getItem(key(profile, mod)) ?? ""); }
  catch { return null; }
}
