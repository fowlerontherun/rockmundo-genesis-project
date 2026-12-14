import { useEffect, useRef, ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import "../theme/tokens.css";
import { TopAppBar } from "./TopAppBar";
import { MobileRadioStrip } from "./MobileRadioStrip";
import { BottomNav } from "./BottomNav";
import { FabMenu } from "./FabMenu";
import { MobileActivityBar } from "./MobileActivityBar";
import { detectDesktopFallback, trackMobileEvent } from "../mobileDiagnostics";
import { MobileAlertWatcher } from "../alerts/MobileAlertWatcher";
import { useMobileOnline } from "../hooks/useMobileOnline";
import { useTranslation } from "@/hooks/useTranslation";

export const MobileShell = ({ children }: { children?: ReactNode }) => {
  const location = useLocation();
  const online = useMobileOnline();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const scrollRef = useRef<HTMLElement | null>(null);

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
    const container = scrollRef.current;
    if (!container) return;

    if (!location.hash) {
      container.scrollTo({ top: 0, behavior: "auto" });
      return;
    }

    let targetId: string;
    try { targetId = decodeURIComponent(location.hash.slice(1)); }
    catch { container.scrollTo({ top: 0, behavior: "auto" }); return; }
    let attempts = 0;
    let timer = 0;
    const findAndScroll = () => {
      const target = document.getElementById(targetId);
      if (target && container.contains(target)) {
        target.scrollIntoView({ block: "start", behavior: "auto" });
        return;
      }
      attempts += 1;
      if (attempts < 6) timer = window.setTimeout(findAndScroll, 50);
    };
    timer = window.setTimeout(findAndScroll, 0);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.search, location.hash]);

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
    <div className="rm-mobile h-[100dvh] min-h-0 overflow-hidden flex flex-col">
      <TopAppBar />
      <MobileRadioStrip />
      {!online && <div role="status" className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">{t("playerControls.offlineNotice")}</div>}
      <MobileAlertWatcher />
      <main
        ref={scrollRef}
        className="rm-mobile-scroll min-h-0 flex-1 overflow-x-hidden"
        style={{ paddingBottom: "calc(var(--m-nav-h) + var(--m-safe-b) + 120px)" }}
      >
        <div className="px-3 pt-3 pb-6 space-y-3">
          <details className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-semibold text-foreground">About the mobile companion</summary>
            <div className="mt-2">
            <strong className="text-foreground">RockMundo Mobile Companion</strong> — manage your day, education, messages and festival plans here. The full RockMundo game is designed for desktop; play on a computer at <a href="https://rockmundo.uk" className="font-semibold text-primary underline underline-offset-2">rockmundo.uk</a>.
            </div>
          </details>
          {children ?? <Outlet />}
        </div>
      </main>
      <MobileActivityBar />
      <FabMenu />
      <BottomNav />
    </div>
  );
};
