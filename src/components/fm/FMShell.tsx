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

export const FMShell = ({ children }: { children: ReactNode }) => {
  const { pathname, hash } = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // The shell stays mounted across routes; do not carry a previous page’s scroll offset.
  useEffect(() => {
    if (!hash) mainRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname, hash]);
  const { language } = useTranslation();
  const mod = findModuleForPath(pathname);

  // Persist the most recent path inside each module so ModuleTabs and
  // the Quick Actions Home button can restore the player's last context.
  useEffect(() => {
    if (pathname !== mod.rootPath) recordModulePath(mod.id, pathname);
  }, [mod.id, mod.rootPath, pathname]);

  return (
    <ChatDockProvider>
      <div
        data-fm-module={mod.id}
        className="fm-shell fm-module-themed flex flex-col h-screen w-screen overflow-hidden bg-fm-bg text-fm-fg"
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-fm-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
        >
          {translateFMText(language, "skipToMain")}
        </a>
        <TopStatusBar />
        <div className="flex-1 flex min-h-0">
          <FMSidebar />
          <div className="flex min-w-0 flex-1 flex-col min-h-0">
            <div className="flex shrink-0 min-w-0 items-center justify-end border-b border-fm-border/60 bg-fm-panel px-3 py-1.5 overflow-x-auto"><FMQuickActions /></div>
          <main ref={mainRef} id="main-content" tabIndex={-1} className="relative min-w-0 flex-1 overflow-auto bg-fm-bg">
            {/* Themed background layer — module-specific, low opacity */}
            <div aria-hidden className="fm-module-bg pointer-events-none absolute inset-0" />
            {/* Brand watermark — barely-there Rockmundo wordmark */}
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-4 right-6 font-bebas tracking-[0.25em] text-fm-fg/[0.04] select-none"
              style={{ fontSize: "min(14vw, 220px)", lineHeight: 1 }}
            >
              ROCKMUNDO
            </div>
            <div className="relative px-4 py-4 lg:px-6 max-w-[1800px] mx-auto w-full">{children}</div>
          </main>
          </div>
        </div>
        <FMChatDock />
        <FMCommandPalette />
        <BugReportButton />
      </div>
    </ChatDockProvider>
  );
};

export default FMShell;
