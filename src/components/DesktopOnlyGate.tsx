import { uiV2Class } from "@/config/uiV2";
import { useEffect, useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getMobileBridgeHref } from "@/mobile/routeBridge";

const MIN_WIDTH = 1440;
const BYPASS_KEY = "rm-desktop-gate-bypass";

const initialBypass = () => {
  if (typeof window === "undefined") return false;
  if (import.meta.env.DEV) return true;
  try {
    if (window.localStorage.getItem(BYPASS_KEY) === "1") return true;
    if (new URLSearchParams(window.location.search).get("desktop") === "off") {
      window.localStorage.setItem(BYPASS_KEY, "1");
      return true;
    }
  } catch {
    // Restricted storage must not prevent using the gate or companion.
  }
  return false;
};

export const DesktopOnlyGate = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const location = useLocation();
  const [width, setWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1920,
  );
  const [bypass, setBypass] = useState(initialBypass);

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const enableBypass = () => {
    try {
      window.localStorage.setItem(BYPASS_KEY, "1");
    } catch {
      // Preview still works for this visit if storage is unavailable.
    }
    setBypass(true);
  };

  if (!bypass && width < MIN_WIDTH) {
    const companionPath = getMobileBridgeHref(location, false);
    return (
      <div className={uiV2Class ? "fixed inset-0 z-[9999] overflow-y-auto bg-fm-bg text-fm-fg p-4 flex flex-col items-center" : "fixed inset-0 z-[9999] flex items-center justify-center bg-fm-bg text-fm-fg p-8"}>
        <div className={uiV2Class ? "my-auto w-full max-w-md space-y-4 text-center" : "max-w-md text-center space-y-5"}>
          <Monitor className="h-16 w-16 mx-auto text-fm-accent" />
          <h1 className="font-bebas text-3xl">{uiV2Class ? "Choose your game view" : "Desktop Only"}</h1>
          <p className="text-sm text-fm-fg-muted leading-relaxed">
            {uiV2Class ? "Use the companion for quick activities, or open the full management game. For the best experience we recommend " : "RockMundo is built for the full desktop experience. Please open this site on a computer with a browser window at least " }{" "}
            <strong>1440&nbsp;×&nbsp;900</strong> pixels wide.
          </p>
          <p className="text-xs text-fm-fg-muted/70">
            Current width: {width}px · {uiV2Class ? "Recommended" : "Required"}: {MIN_WIDTH}px
          </p>
          <div className="flex justify-center">
            <Button asChild className="min-h-11">
              <Link to={companionPath ?? "/mobile"}>
                <Smartphone className="size-4" aria-hidden />
                {companionPath ? "Open mobile companion" : "Open Today in mobile companion"}
              </Link>
            </Button>
          </div>
          <button
            onClick={enableBypass}
            className={uiV2Class ? "min-h-11 w-full rounded-md border border-fm-border px-3 py-2 text-sm text-fm-accent hover:bg-fm-panel" : "text-[10px] text-fm-accent border border-fm-border px-3 py-1.5 rounded-sm hover:bg-fm-panel"}
          >
            {uiV2Class ? "Open full game" : "Preview anyway (dev)"}
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default DesktopOnlyGate;
