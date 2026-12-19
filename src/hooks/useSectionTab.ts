import { useSearchParams } from "react-router-dom";

/** Keep management section links shareable while preserving unrelated URL parameters. */
export function useSectionTab<T extends string>(defaultTab: T, allowedTabs: readonly T[]) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab = requested && allowedTabs.includes(requested as T) ? requested as T : defaultTab;
  const setTab = (value: T) => {
    if (!allowedTabs.includes(value)) return;
    const next = new URLSearchParams(params);
    if (value === defaultTab) next.delete("tab");
    else next.set("tab", value);
    setParams(next, { replace: true });
  };
  return [tab, setTab] as const;
}
