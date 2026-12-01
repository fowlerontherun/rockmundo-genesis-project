import { useEffect, useState, useSyncExternalStore } from "react";

export function isMobileVisible() {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}

export function isMobileForeground() {
  return isMobileVisible() && (typeof navigator === "undefined" || navigator.onLine !== false);
}

function subscribeForeground(callback: () => void) {
  document.addEventListener("visibilitychange", callback);
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    document.removeEventListener("visibilitychange", callback);
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

/** Foreground-only network activity; does not change global Query lifecycle or audio. */
export function useMobileForeground() {
  return useSyncExternalStore(subscribeForeground, isMobileForeground, () => true);
}

/** Clock updates are local presentation only. Stop ticking while hidden and
 * recompute from real wall time immediately when the page becomes visible. */
export function useMobileVisibleClock(intervalMs: number, enabled = true) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    const stop = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = undefined;
    };
    const sync = () => {
      stop();
      if (!isMobileVisible()) return;
      setNow(new Date());
      timer = window.setInterval(() => {
        if (isMobileVisible()) setNow(new Date());
      }, intervalMs);
    };
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      document.removeEventListener("visibilitychange", sync);
      stop();
    };
  }, [intervalMs, enabled]);
  return now;
}
