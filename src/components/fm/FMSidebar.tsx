import type { PrimaryBandRecord } from "@/hooks/usePrimaryBand";
import { CareerSummary } from "./CareerSummary";
import { uiV2Class } from "@/config/uiV2";
import { CharacterPortrait } from "@/components/game-art/GameArtwork";
import type { PlayerProfile } from "@/hooks/useGameData";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth-context";
import { getNavigationDestinations, readNavigationStore, NAVIGATION_STORE_CHANGED } from "@/lib/navigationProductivity";
import { Star } from "lucide-react";
import { compactSidebarGroups, sidebarDestinationKey } from "@/lib/sidebarNavigation";
import type { useUserRole } from "@/hooks/useUserRole";
import type { CurrentMayorOffice } from "@/hooks/useCurrentMayorOffice";
import { useUnifiedInboxUnreadCount } from "@/hooks/useUnifiedInbox";
import { version } from "@/components/VersionHeader";
import { findModuleForPath, partitionFMModules, mostSpecificNavigationPath } from "@/config/fmNavigation";
import {
  buildMayorOfficePath,
  getMayorOfficeCityId,
  getMayorOfficeSection,
  isMayorOfficePath,
  MAYOR_OFFICE_MODULE_LABEL,
  MAYOR_OFFICE_SIDEBAR,
  MAYOR_OFFICE_MODULE_ICON,
  MAYOR_OFFICE_TABS,
} from "@/config/mayorOfficeNavigation";
import { ChevronDown, ChevronRight, Bell, History, Handshake, Hammer, PanelLeftClose, PanelLeftOpen, Users, FileText, type LucideIcon } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { translateFMLabel, translateFMText } from "@/i18n/fm";
import { cn } from "@/lib/utils";
import logo from "@/assets/rockmundo-new-logo.png";

const COLLAPSED_KEY = "fm-sidebar-collapsed";
const SUPPORT_OPPORTUNITIES_PATH = "/gigs/advanced/support";

type SidebarItem = {
  label: string;
  path: string;
  icon?: LucideIcon;
  active: boolean;
};

type SidebarGroup = {
  label: string;
  items: SidebarItem[];
};

export const FMSidebar = ({ role, mayor, profile, band }: {
  band?: PrimaryBandRecord | null;
  role: ReturnType<typeof useUserRole>;
  mayor?: CurrentMayorOffice | null;
  profile: PlayerProfile | null;
}) => {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { language, t } = useTranslation();
  const mod = findModuleForPath(pathname);
  const { isAdmin, userRole } = role;
  const { user } = useAuth();
  const [navigationVersion, setNavigationVersion] = useState(0);
  useEffect(() => {
    const refresh = () => setNavigationVersion(v => v + 1);
    window.addEventListener(NAVIGATION_STORE_CHANGED, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(NAVIGATION_STORE_CHANGED, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const allowedDestinations = useMemo(() => new Map(getNavigationDestinations(userRole).map(item => [item.path, item])), [userRole]);
  const navigationStore = useMemo(() => readNavigationStore(user?.id), [user?.id, navigationVersion]);
  const favourites = navigationStore.favourites.flatMap(item => {
    const destination = allowedDestinations.get(item.path);
    return destination?.favouriteEligible ? [destination] : [];
  }).slice(0, 6);
  const unread = useUnifiedInboxUnreadCount();
  const name = profile?.display_name || profile?.username;
  const { primary, overflow } = partitionFMModules(isAdmin());
  const modules = [...primary, ...overflow];
  const [moreModulesOpen, setMoreModulesOpen] = useState(false);
  const mayorOffice = isMayorOfficePath(pathname);
  const mayorCityId = getMayorOfficeCityId(pathname);
  const mayorSection = getMayorOfficeSection(search);

  const groups = useMemo<SidebarGroup[]>(() => {
    if (mayorOffice && mayorCityId) {
      return [...MAYOR_OFFICE_SIDEBAR, { label: "Overview", items: MAYOR_OFFICE_TABS.filter(tab => !MAYOR_OFFICE_SIDEBAR.some(group => group.items.some(item => item.section === tab.section))) }].filter(group => group.items.length > 0).map((group) => ({
        label: group.label,
        items: group.items.map((item) => ({
          label: item.label,
          path: buildMayorOfficePath(mayorCityId, item.section),
          icon: item.icon,
          active: item.section === mayorSection,
        })),
      }));
    }

    if (uiV2Class && mod.id === "admin" && userRole !== "admin") return [];
    const sidebarGroups: SidebarGroup[] = mod.sidebar.map((group) => ({
      label: group.label,
      items: group.items.flatMap((item): SidebarItem[] => {
        if (mod.id === "band-live" && item.path === "/band/equipment") {
          return [
            {
              label: "Band Equipment",
              path: "/stage-equipment",
              icon: Hammer,
              active: pathname === "/stage-equipment" || pathname.startsWith("/stage-equipment/"),
            },
            {
              label: "Show Crew",
              path: "/band-crew",
              icon: Users,
              active: pathname === "/band-crew" || pathname.startsWith("/band-crew/"),
            },
          ];
        }

        // The standalone Stage Setup page was an obsolete hardcoded demo. Old
        // bookmarks redirect to Band Equipment, but it should no longer be advertised.
        if (mod.id === "band-live" && item.path === "/stage-setup") {
          return [];
        }

        // Band Equipment is surfaced once under Your Band. The old Perform copy
        // used the legacy "Stage Equipment" name and duplicated the destination.
        if (mod.id === "band-live" && group.label === "Perform" && item.path === "/stage-equipment") {
          return [];
        }

        return [{
          label: item.label,
          path: item.path,
          icon: item.icon,
          active: pathname === item.path || pathname.startsWith(item.path + "/"),
        }];
      }),
    }));

    // Support availability is a first-class Band workflow, so keep it visible in
    // the persistent navigation rather than relying on a Band hub tile that a
    // player may never visit. The route already resolves to the Band module via
    // the /gigs match path.
    if (mod.id === "band-live") {
      const performGroup = sidebarGroups.find((group) => group.label === "Perform");
      if (performGroup && !performGroup.items.some((item) => item.path === SUPPORT_OPPORTUNITIES_PATH)) {
        const myGigsIndex = performGroup.items.findIndex((item) => item.path === "/band/gigs");
        const supportItem: SidebarItem = {
          label: "Support Opportunities",
          path: SUPPORT_OPPORTUNITIES_PATH,
          icon: Handshake,
          active: pathname === SUPPORT_OPPORTUNITIES_PATH || pathname.startsWith(SUPPORT_OPPORTUNITIES_PATH + "/"),
        };
        performGroup.items.splice(myGigsIndex >= 0 ? myGigsIndex + 1 : 0, 0, supportItem);
      }
    }

    const existing = new Set(sidebarGroups.flatMap(group => group.items.map(item => sidebarDestinationKey(item.path))));
    const extra = mod.subTabs.filter(tab => { const key = sidebarDestinationKey(tab.path); if (existing.has(key) || tab.path === "/stage-setup" || tab.path === "/band/equipment") return false; existing.add(key); return true; });
    if (extra.length) sidebarGroups.unshift({ label: "Overview", items: extra.map(tab => ({ ...tab, active: mostSpecificNavigationPath(pathname, extra.map(item => item.path)) === tab.path })) });
    return compactSidebarGroups(sidebarGroups, mod.rootPath, pathname);
  }, [userRole, mayorCityId, mayorOffice, mayorSection, mod.id, mod.rootPath, mod.sidebar, mod.subTabs, pathname]);

  const [storedCollapsed, setCollapsed] = useState<boolean>(() => {
    const compact = Boolean(uiV2Class && window.innerWidth < 700);
    try {
      const saved = localStorage.getItem(COLLAPSED_KEY);
      return saved === null ? compact : saved === "1";
    } catch { return compact; }
  });
  const [narrow, setNarrow] = useState(() => Boolean(uiV2Class && typeof window !== "undefined" && window.innerWidth < 768));
  const [narrowOpen, setNarrowOpen] = useState(false);
  const collapsed = narrow ? !narrowOpen : storedCollapsed;
  useEffect(() => {
    if (!uiV2Class || !window.matchMedia) return;
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => { setNarrow(media.matches); setNarrowOpen(false); };
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => { setNarrowOpen(false); }, [pathname, search]);
  useEffect(() => {
    if (!narrowOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setNarrowOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [narrowOpen]);
  const groupScope = mayorOffice ? `mayor:${mayorCityId}` : mod.id;
  const groupKey = (label: string) => `${groupScope}:${label}`;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((g, index) => [`${groupScope}:${g.label}`, g.items.some(item => item.active) || g.label === "Overview" || index === 0]))
  );

  useEffect(() => {
    setOpenGroups((current) => {
      const next = { ...current };
      let changed = false;
      for (const [index, group] of groups.entries()) {
        const key = `${groupScope}:${group.label}`;
        if (!(key in next) || (group.items.some((item) => item.active) && !next[key])) {
          next[key] = group.items.some(item => item.active) || group.label === "Overview" || index === 0;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [groups, groupScope]);

  const toggleCollapsed = () => {
    if (narrow) { setNarrowOpen(open => !open); return; }
    setCollapsed((c) => {
      const next = !c;
      try { localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0"); } catch { /* noop */ }
      return next;
    });
  };

  const toggleGroup = (label: string) => setOpenGroups((g) => ({ ...g, [groupKey(label)]: !(g[groupKey(label)] ?? true) }));
  const shellLabel = mayorOffice ? MAYOR_OFFICE_MODULE_LABEL : mod.label;

  return (
    <aside
      className={cn(
        "shrink-0 bg-fm-panel border-r border-fm-border flex flex-col motion-safe:transition-[width] duration-150",
        collapsed ? "w-14" : "w-60",
        uiV2Class && "rm-responsive-sidebar", narrow && narrowOpen && "rm-sidebar-expanded"
      )}
    >
      {uiV2Class ? (
        <div className="rm-identity shrink-0 border-b border-fm-border">
        <button type="button" onClick={() => navigate("/character")}
          aria-label={translateFMLabel(language, "My Life")}
          className="rm-player flex w-full items-center gap-2 p-2 text-left hover:bg-fm-panel-2">
          <CharacterPortrait id={profile?.id} name={name} src={profile?.avatar_url}
            className={cn("shrink-0 rounded-md border border-fm-accent/50", collapsed ? "h-10 w-10" : "h-14 w-14")} />
          {!collapsed && <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{name || "—"}</span>
            <span className="block truncate text-xs text-fm-fg-muted">{!profile || band === undefined ? "—" : band?.bands?.name || (band ? "—" : t("playerControls.noBand"))}</span>
            {profile && band?.role && <span className="block truncate text-xs text-fm-accent">{band.role}</span>}
          </span>}
        </button>
        {!collapsed && profile && <CareerSummary key={profile.id} />}
        </div>
      ) : <button
        onClick={() => navigate("/home")}
        className="h-11 flex items-center gap-2 px-2.5 border-b border-fm-border hover:bg-fm-panel-2 transition-colors"
        title={translateFMText(language, "rockmundoHome")}
        aria-label={translateFMText(language, "goHome")}
      >
        <img src={logo} alt="Rockmundo" className="h-7 w-7 object-contain shrink-0" />
        {!collapsed && (
          <span className="font-bebas text-[18px] tracking-[0.1em] text-fm-fg leading-none">
            ROCKMUNDO
          </span>
        )}
      </button>}

      <div className={cn("flex items-center justify-between border-b border-fm-border", uiV2Class ? "min-h-11 px-1" : "h-9 px-3")}>
        {!collapsed && (
          <span className="text-[12px] font-medium tracking-tight text-fm-fg truncate">
            {translateFMLabel(language, shellLabel)}
          </span>
        )}
        <button
          onClick={toggleCollapsed}
          className={cn("ml-auto p-1 rounded-[6px] hover:bg-fm-panel-2 text-fm-fg-muted", uiV2Class && "min-h-11 min-w-11 grid place-items-center") }
          title={translateFMText(language, collapsed ? "expand" : "collapse")}
          aria-label={translateFMText(language, collapsed ? "expandSidebar" : "collapseSidebar")}
          aria-expanded={!collapsed}
        >
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="flex flex-1 min-h-0 flex-col overflow-y-auto py-2 fm-scrollbar-thin">
        {!uiV2Class && <nav aria-label={translateFMText(language, "primaryModules")} className="shrink-0 space-y-1 px-2 pb-3 mb-3 border-b border-fm-border/60">
          {modules.filter(module => primary.includes(module) || moreModulesOpen || module.id === mod.id).map(module => { const Icon = module.icon; const active = !mayorOffice && module.id === mod.id; return <button key={module.id} type="button" onClick={() => navigate(module.rootPath)} aria-label={translateFMLabel(language, module.label)} title={translateFMLabel(language, module.label)} aria-current={active ? "true" : undefined} className={cn("flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm font-medium", active ? "bg-fm-accent/15 text-fm-accent" : "text-fm-fg-muted hover:bg-fm-panel-2 hover:text-fm-fg")}><Icon className="h-4 w-4 shrink-0" aria-hidden />{!collapsed && <span className="truncate">{translateFMLabel(language, module.label)}</span>}</button>; })}
          {overflow.some(module => module.id !== mod.id) && <button type="button" onClick={() => setMoreModulesOpen(open => !open)} aria-expanded={moreModulesOpen} aria-label={moreModulesOpen ? "Hide additional modules" : "Show additional modules"} title={moreModulesOpen ? "Hide additional modules" : "More modules"} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm text-fm-fg-muted hover:bg-fm-panel-2 hover:text-fm-fg">{moreModulesOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}{!collapsed && <span>More</span>}</button>}
          {mayor && <button type="button" onClick={() => navigate(buildMayorOfficePath(mayor.cityId))} aria-label={translateFMLabel(language, MAYOR_OFFICE_MODULE_LABEL)} title={translateFMLabel(language, MAYOR_OFFICE_MODULE_LABEL)} aria-current={mayorOffice ? "true" : undefined} className={cn("flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm", mayorOffice ? "bg-fm-accent/15 text-fm-accent" : "text-fm-fg-muted hover:bg-fm-panel-2")}><MAYOR_OFFICE_MODULE_ICON className="h-4 w-4 shrink-0" aria-hidden />{!collapsed && translateFMLabel(language, MAYOR_OFFICE_MODULE_LABEL)}</button>}
        </nav>}
        <div className={cn("shrink-0 px-2 pb-2", (collapsed || favourites.length === 0) && "hidden")}>
          {!collapsed && favourites.length > 0 && <nav aria-label={translateFMText(language, "favourites")} className="mt-2">
            <p className="px-2 py-1 text-xs font-medium text-fm-fg-muted">{translateFMText(language, "favourites")}</p>
            {favourites.map(item => <button type="button" key={item.path} onClick={() => navigate(item.path)} aria-current={pathname + search === item.path ? "page" : undefined} className="flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-fm-fg-muted hover:bg-fm-panel-2 hover:text-fm-fg"><Star className="h-3.5 w-3.5 shrink-0" aria-hidden /><span className="truncate">{translateFMLabel(language, item.label)}</span></button>)}
          </nav>}
        </div>
        <nav className="shrink-0" aria-label={translateFMText(language, "sections", { module: translateFMLabel(language, shellLabel) })}>
        {groups.map((group) => (
          <div key={group.label} className="mb-2">
            {!collapsed && (
              <button
                onClick={() => toggleGroup(group.label)}
                className="w-full flex items-center justify-between px-3 py-1 text-[11px] text-fm-fg-muted hover:text-fm-fg"
                aria-expanded={(openGroups[groupKey(group.label)] ?? true)}
              >
                <span>{translateFMLabel(language, group.label)}</span>
                {(openGroups[groupKey(group.label)] ?? true) ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              </button>
            )}
            {(collapsed || (openGroups[groupKey(group.label)] ?? true)) && (
              <div className="space-y-px px-1">
                {group.items.map((item) => {
                  const Icon = item.icon ?? FileText;
                  const translatedItemLabel = translateFMLabel(language, item.label);
                  return (
                    <button
                      key={item.path}
                      onClick={() => navigate(item.path)}
                      title={collapsed ? translatedItemLabel : undefined}
                      aria-label={translatedItemLabel}
                      aria-current={item.active ? "page" : undefined}
                      className={cn(
                        "w-full flex items-center gap-2 px-2.5 min-h-8 py-1.5 rounded-lg text-[13px] transition-colors",
                        item.active
                          ? "bg-fm-accent/15 text-fm-accent"
                          : "text-fm-fg-muted hover:text-fm-fg hover:bg-fm-panel-2",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {!collapsed && <span className="truncate">{translatedItemLabel}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        </nav>
      </div>
      <div className="border-t border-fm-border/60 p-2 space-y-1">
        {uiV2Class && isAdmin() && (
          <button type="button" onClick={() => navigate("/admin")} aria-label={translateFMLabel(language, "Admin")}
            aria-current={mod.id === "admin" ? "page" : undefined}
            className="flex min-h-9 w-full items-center gap-2 rounded px-2 text-sm text-fm-fg-muted hover:bg-fm-panel-2">
            <Hammer className="h-4 w-4" aria-hidden />{!collapsed && translateFMLabel(language, "Admin")}
          </button>
        )}
        {[{path:"/inbox",label:"Inbox",Icon:Bell},{path:"/version-history",label:"Version history",Icon:History}].map(({path,label,Icon}) => <button key={path} onClick={() => navigate(path)} title={translateFMLabel(language,label)} aria-label={path === "/inbox" && unread && unread > 0 ? `${translateFMLabel(language,label)}: ${unread}` : translateFMLabel(language,label)} aria-current={pathname === path ? "page" : undefined} className={cn("relative flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm", pathname === path ? "bg-fm-accent/15 text-fm-accent" : "text-fm-fg-muted hover:bg-fm-panel-2 hover:text-fm-fg")}><Icon className="h-4 w-4 shrink-0" aria-hidden />{!collapsed && <span className="truncate">{translateFMLabel(language,label)}{path === "/version-history" ? ` · v${version}` : ""}</span>}{path === "/inbox" && unread && unread > 0 ? <span className={cn("rounded-full bg-fm-bad px-1 text-[10px] text-white", collapsed ? "absolute right-0 top-0" : "ml-auto")}>{unread}</span> : null}</button>)}

      </div>
    </aside>
  );
};

export default FMSidebar;
