import { useTranslation } from "@/hooks/useTranslation";
import { useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CareerContext } from "@/features/progression/useCareerDisplay";

export function CareerSummary() {
  const { t } = useTranslation();
  const career = useContext(CareerContext);
  const total = career?.progress != null ? career.total : undefined;
  const previous = useRef(total);
  const [gain, setGain] = useState<number | null>(null);

  useEffect(() => {
    const last = previous.current;
    previous.current = total;
    if (last == null || total == null || total <= last) {
      setGain(null);
      return;
    }
    setGain(total - last);
    const timeout = window.setTimeout(() => setGain(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [total]);

  if (!career) return null;
  const { title, level, detail, progress, next } = career;
  return (
    <Link to="/progression" title={detail} className="block space-y-1 px-3 pb-3 text-xs hover:bg-fm-panel-2">
      <span className="flex justify-between gap-1">
        <span className="truncate">{title}</span>
        <strong className="shrink-0 text-fm-accent">{level}/100</strong>
      </span>
      {progress !== null && (
        <span className="block h-1.5 overflow-hidden rounded-sm bg-fm-border" aria-hidden>
          <span className="block h-full bg-fm-accent motion-safe:transition-[width]" style={{ width: progress + "%" }} />
        </span>
      )}
      <span className="block text-fm-fg-muted">
        {level === 100 ? t("playerControls.maximumLevel") : total != null && next != null
          ? `${total.toLocaleString()} / ${next.toLocaleString()} XP` : t("playerControls.unavailableXp")}
      </span>
      <span role="status" className="text-fm-good">{gain && `+${gain.toLocaleString()} XP`}</span>
    </Link>
  );
}
