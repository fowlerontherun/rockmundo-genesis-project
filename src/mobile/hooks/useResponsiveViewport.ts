import { useEffect } from "react";
import { visibleViewport } from "../responsivePresentation";
/** Listen only to browser events. Do not remount routes or query game data on resize. */
export function useResponsiveViewport(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const update = () => {
      const target = document.activeElement;
      const editable = target instanceof HTMLElement && (target.isContentEditable || target.matches("input:not([type=button]):not([type=checkbox]):not([type=radio]),textarea"));
      const state = visibleViewport(window.innerHeight, viewport?.height, viewport?.scale, Boolean(editable));
      root.style.setProperty("--rm-visible-height", state.height + "px");
      root.dataset.rmKeyboard = state.keyboard ? "open" : "closed";
    };
    update();
    viewport?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    let frame = 0;
    const afterFocus = () => { window.cancelAnimationFrame(frame); frame = window.requestAnimationFrame(update); };
    document.addEventListener("focusin", afterFocus);
    document.addEventListener("focusout", afterFocus);
    return () => { viewport?.removeEventListener("resize", update); window.removeEventListener("resize", update); document.removeEventListener("focusin", afterFocus); document.removeEventListener("focusout", afterFocus); window.cancelAnimationFrame(frame); root.style.removeProperty("--rm-visible-height"); delete root.dataset.rmKeyboard; };
  }, [enabled]);
}
