import { useSyncExternalStore } from "react";

/** Browser connectivity is a hint, not proof that the game server is reachable. */
export function isMobileOnline() {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useMobileOnline() {
  return useSyncExternalStore(subscribe, isMobileOnline, () => true);
}
