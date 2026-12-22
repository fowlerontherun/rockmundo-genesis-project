import { useEffect, useState } from "react";
import { getBattleNewsDateRanges } from "./battleNewsDates";

export function useNewsEdition() {
  const [edition, setEdition] = useState(() => getBattleNewsDateRanges(new Date()));
  useEffect(() => {
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = new Date();
      const next = getBattleNewsDateRanges(now);
      setEdition(current => current.todayStart === next.todayStart &&
        current.tomorrowStart === next.tomorrowStart ? current : next);
      timer = window.setTimeout(schedule, Date.parse(next.tomorrowStart) - now.getTime());
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, []);
  return edition;
}
