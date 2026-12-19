import { useEffect, type RefObject } from "react";
import { useLocation } from "react-router-dom";

const ANCHOR_WAIT_MS = 5000;

/** Scroll only the active shell and follow fragments even when route content loads lazily. */
export function useNavigationScroll(scrollRef: RefObject<HTMLElement>, viewId?: string) {
  const { pathname, hash, key } = useLocation();
  // Revisit explicit anchor clicks, but leave filter-only changes alone unless the caller identifies a new view.
  const fragmentNavigation = hash ? key : undefined;

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const scrollToTop = () => container.scrollTo({ top: 0, left: 0, behavior: "instant" });

    let targetId: string;
    try {
      targetId = decodeURIComponent(hash.slice(1));
    } catch {
      scrollToTop();
      return;
    }

    if (!targetId) {
      scrollToTop();
      return;
    }

    const scrollToTarget = () => {
      const target = container.ownerDocument.getElementById(targetId);
      if (!target || !container.contains(target)) return false;
      if (target === container) scrollToTop();
      else target.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
      return true;
    };

    if (scrollToTarget()) return;
    // Never leave the previous page's scroll offset in place while the new target loads.
    scrollToTop();
    const observer = new MutationObserver(() => {
      if (scrollToTarget()) stopWaiting();
    });
    const timeout = window.setTimeout(() => observer.disconnect(), ANCHOR_WAIT_MS);
    const stopWaiting = () => {
      observer.disconnect();
      window.clearTimeout(timeout);
    };
    observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ["id"] });
    return stopWaiting;
  }, [pathname, hash, fragmentNavigation, scrollRef, viewId]);
}
