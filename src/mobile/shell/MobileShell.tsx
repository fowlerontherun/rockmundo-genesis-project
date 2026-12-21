import { uiV2Class } from "@/config/uiV2";
import "@/components/fm/ui-v2.css";
import { useResponsiveViewport } from "@/mobile/hooks/useResponsiveViewport";
import { useEffect, useRef, ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import "../theme/tokens.css";
import { TopAppBar } from "./TopAppBar";
import { MobileRadioStrip } from "./MobileRadioStrip";
import { BottomNav } from "./BottomNav";
import { MobileActivityBar } from "./MobileActivityBar";
import { detectDesktopFallback, trackMobileEvent } from "../mobileDiagnostics";
import { MobileAlertWatcher } from "../alerts/MobileAlertWatcher";
import { useMobileOnline } from "../hooks/useMobileOnline";
import { useTranslation } from "@/hooks/useTranslation";
import { useNavigationScroll } from "@/hooks/useNavigationScroll";

export const MobileShell = ({ children }: { children?: ReactNode }) => {
  const location = useLocation();
  const online = useMobileOnline();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLElement>(null);
  useResponsiveViewport(Boolean(uiV2Class));
  // Today and booking share a path but replace the whole content panel.
  const params = new URLSearchParams(location.search);
  const isHome = location.pathname.replace(/\/+$/, "") === "/mobile";
  const booking = params.get("view") === "book";
  const bookingRecovery = params.get("activity") === "recovery";
  useNavigationScroll(scrollRef, isHome ? (booking ? (bookingRecovery ? "recovery" : "booking") : "today") : undefined);

  useEffect(() => {
    document.documentElement.classList.add("rm-mobile-root");
    return () => document.documentElement.classList.remove("rm-mobile-root");
  }, []);

  useEffect(() => {
    const startedAt = performance.now();
    trackMobileEvent("mobile_route_viewed", { route: location.pathname });
    const id = window.setTimeout(() => {
      trackMobileEvent("mobile_route_load_completed", {
        route: location.pathname,
        durationBucket: performance.now() - startedAt < 1000 ? "under_1s" : "over_1s",
      });
      detectDesktopFallback(location.pathname);
    }, 0);
    return () => {
      window.clearTimeout(id);
      trackMobileEvent("mobile_route_abandoned", { route: location.pathname });
    };
  }, [location.pathname]);

  useEffect(() => {
    // Global Query reconnect listeners are deliberately disabled by pageLifecycle.
    // Refresh only the companion schedule, and defer it if the page is hidden.
    let refreshPending = false;
    const refresh = () => {
      if (!refreshPending || navigator.onLine === false || document.visibilityState === "hidden") return;
      refreshPending = false;
      void queryClient.invalidateQueries({ queryKey: ["mobile-day-schedule"], refetchType: "active" });
    };
    const offline = () => trackMobileEvent("mobile_connection_lost", { category: "connection" });
    const online = () => {
      trackMobileEvent("mobile_connection_restored", { category: "connection" });
      refreshPending = true;
      refresh();
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [queryClient]);

  return (
    <div className={`rm-mobile h-[100dvh] min-h-0 overflow-hidden flex flex-col ${uiV2Class ?? ""}`}>
      {uiV2Class && <a href="#mobile-main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-3">{t("playerControls.skipToContent")}</a>}
      <TopAppBar />
      <MobileRadioStrip />
      {!online && <div role="status" className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">{t("playerControls.offlineNotice")}</div>}
      <MobileAlertWatcher />
      <main
        ref={scrollRef}
        id="mobile-main-content" tabIndex={uiV2Class ? -1 : undefined} aria-label="Companion page" className="rm-mobile-scroll min-h-0 min-w-0 flex-1 overflow-x-hidden"
      >
        <div className={uiV2Class ? "rm-companion-content min-w-0 mx-auto w-full max-w-4xl px-3 py-3 space-y-3" : "px-3 py-3 space-y-3"}>
          {children ?? <Outlet />}
        </div>
      </main>
      <footer className="shrink-0" aria-label="Companion controls">
        <MobileActivityBar />
        <BottomNav />
      </footer>
    </div>
  );
};
