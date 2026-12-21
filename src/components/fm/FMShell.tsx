import { useResponsiveViewport } from "@/mobile/hooks/useResponsiveViewport";
import { CareerContext, useCareerDisplay } from "@/features/progression/useCareerDisplay";
import { usePrimaryBand } from "@/hooks/usePrimaryBand";
import { uiV2Class } from "@/config/uiV2";
import { useGameData } from "@/hooks/useGameData";
import { useUserRole } from "@/hooks/useUserRole";
import { useCurrentMayorOffice } from "@/hooks/useCurrentMayorOffice";
import { saveShellPage } from "@/lib/shellHistory";
import { ModuleTabs } from "./ModuleTabs";
import "./ui-v2.css";
import "./shell-v2.css";
import { ReactNode, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { TopStatusBar } from "./TopStatusBar";
import { FMQuickActions } from "./FMQuickActions";
import { FMSidebar } from "./FMSidebar";
import { ChatDockProvider } from "./chat/ChatDockContext";
import { FMChatDock } from "./chat/FMChatDock";
import { FMCommandPalette } from "./FMCommandPalette";
import { BugReportButton } from "@/components/bug-report/BugReportButton";
import { findModuleForPath } from "@/config/fmNavigation";
import { useTranslation } from "@/hooks/useTranslation";
import { translateFMText } from "@/i18n/fm";
import { recordModulePath } from "@/lib/fmHistory";
import { useNavigationScroll } from "@/hooks/useNavigationScroll";

export const FMShell = ({ children }: { children: ReactNode }) => {
  const { pathname, search, hash } = useLocation();
  const { profile: gameProfile, error, loading } = useGameData();
  const { profileId, career } = useCareerDisplay();
  const band = usePrimaryBand();
  const profile = uiV2Class && (loading || error || gameProfile?.id !== profileId) ? null : gameProfile;
  const role = useUserRole();
  const { data: mayor } = useCurrentMayorOffice();
  const mainRef = useRef<HTMLElement>(null);

  useNavigationScroll(mainRef);
  useResponsiveViewport(Boolean(uiV2Class));
  const { language, t } = useTranslation();
  const mod = findModuleForPath(pathname);

  // Persist the most recent path inside each module so ModuleTabs and
  // the Quick Actions Home button can restore the player's last context.
  useEffect(() => {
    if (uiV2Class) return saveShellPage(profile?.id, mod, pathname + search + hash);
    if (pathname !== mod.rootPath) recordModulePath(mod.id, pathname);
  }, [mod, profile?.id, pathname, search, hash]);

  return (
    <CareerContext.Provider value={career}>
    <ChatDockProvider>
      <div
        data-fm-module={mod.id}
        className={`fm-shell ${uiV2Class ?? "fm-module-themed"} flex flex-col h-screen w-screen overflow-hidden bg-fm-bg text-fm-fg`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-fm-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          {translateFMText(language, "skipToMain")}
        </a>
        <TopStatusBar profileId={profileId}>
          {uiV2Class && <FMCommandPalette userRole={role.userRole} />}
        </TopStatusBar>
        {uiV2Class && (
          <div className="rm-full-navigation flex shrink-0 min-w-0 flex-wrap items-center border-b border-fm-border bg-fm-panel pr-2">
            <ModuleTabs mayorOffice={mayor} profileId={profile?.id} />
            <FMQuickActions profileId={profile?.id} />
            <a className="rm-companion-link flex min-h-11 shrink-0 items-center px-2 text-xs font-semibold text-fm-accent" href="/mobile?mobile=1">{t("playerControls.companionMode")}</a>
          </div>
        )}
        <div className="rm-full-body relative flex-1 flex min-h-0 min-w-0">
          <FMSidebar role={role} mayor={mayor} profile={profile} band={band.isError ? undefined : band.data} />
          <div className="flex min-w-0 flex-1 flex-col min-h-0">
            {!uiV2Class && (
              <div className="flex shrink-0 min-w-0 items-center justify-end border-b border-fm-border/60 bg-fm-panel px-3 py-1.5 overflow-x-auto">
                <FMQuickActions />
              </div>
            )}
            <main ref={mainRef} id="main-content" tabIndex={-1} className="relative min-w-0 flex-1 overflow-auto bg-fm-bg">
              {!uiV2Class && (
                <>
                  <div aria-hidden className="fm-module-bg pointer-events-none absolute inset-0" />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute bottom-4 right-6 font-bebas tracking-[0.25em] text-fm-fg/[0.04] select-none"
                    style={{ fontSize: "min(14vw, 220px)", lineHeight: 1 }}
                  >
                    ROCKMUNDO
                  </div>
                </>
              )}
              <div className="relative px-4 py-4 lg:px-6 max-w-[1800px] mx-auto w-full">{children}</div>
            </main>
          </div>
        </div>
        <FMChatDock primaryBand={band.data} />
        {!uiV2Class && <FMCommandPalette userRole={role.userRole} />}
        <BugReportButton />
      </div>
    </ChatDockProvider>
    </CareerContext.Provider>
  );
};

export default FMShell;
