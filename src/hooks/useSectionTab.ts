import { useSearchParams } from "react-router-dom";

/**
 * Keep section links shareable while preserving unrelated URL parameters.
 * Inner menus pass their own `param` so they never fight the page's main `tab`.
 */
export function useSectionTab<T extends string>(defaultTab: T, allowedTabs: readonly T[], param = "tab") {
  const [params, setParams] = useSearchParams();
  const requested = params.get(param);
  const tab = requested && allowedTabs.includes(requested as T) ? requested as T : defaultTab;
  const setTab = (value: T) => {
    if (!allowedTabs.includes(value)) return;
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value === defaultTab) next.delete(param);
      else next.set(param, value);
      return next;
    }, { replace: true });
  };
  return [tab, setTab] as const;
}
