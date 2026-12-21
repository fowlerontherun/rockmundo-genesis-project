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
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => { viewport?.removeEventListener("resize", update); window.removeEventListener("resize", update); document.removeEventListener("focusin", update); document.removeEventListener("focusout", update); root.style.removeProperty("--rm-visible-height"); delete root.dataset.rmKeyboard; };
  }, [enabled]);
}
