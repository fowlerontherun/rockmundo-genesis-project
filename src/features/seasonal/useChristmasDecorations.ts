import { useCallback, useEffect, useState } from "react";
import { CHRISTMAS_OPT_OUT_KEY } from "./christmas";

/** Fired when this tab changes the choice, so every mounted reader re-reads it. */
const SYNC_EVENT = "rockmundo:christmas-decorations-sync";

const readOff = (): boolean => {
  try {
    return localStorage.getItem(CHRISTMAS_OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
};

const writeOff = (off: boolean) => {
  try {
    if (off) localStorage.setItem(CHRISTMAS_OPT_OUT_KEY, "1");
    else localStorage.removeItem(CHRISTMAS_OPT_OUT_KEY);
  } catch {
    /* storage unavailable: keep the in-memory choice */
  }
};

/**
 * Shared on/off state for the festive cosmetics. The header control and the
 * full-screen snowfall read the same value, so switching one switches both.
 */
export function useChristmasDecorations() {
  const [off, setOffState] = useState(readOff);

  useEffect(() => {
    const sync = () => setOffState(readOff());
    window.addEventListener(SYNC_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SYNC_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setOff = useCallback((next: boolean) => {
    writeOff(next);
    setOffState(next);
    window.dispatchEvent(new Event(SYNC_EVENT));
  }, []);

  const toggle = useCallback(() => setOff(!off), [off, setOff]);

  return { off, setOff, toggle };
}
