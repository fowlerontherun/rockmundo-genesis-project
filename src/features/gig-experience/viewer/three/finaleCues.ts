import type { GigViewerEvent } from "../../events/types";

export function finaleCues(events: readonly GigViewerEvent[], at: number, reducedMotion: boolean) {
  const finale = events.find(e => e.eventType === "finale_started");
  const exit = events.find(e => e.visualPayload.type === "band_exit" && (!finale || e.scheduledOffsetMs >= finale.scheduledOffsetMs));
  if (!finale || at < finale.scheduledOffsetMs) return null;
  const end = exit?.scheduledOffsetMs ?? finale.scheduledOffsetMs + Math.max(1, finale.durationMs);
  const progress = Math.max(0, Math.min(1, (at - finale.scheduledOffsetMs) / Math.max(1, end - finale.scheduledOffsetMs)));
  const leaving = at >= end;
  const departure = leaving ? Math.max(0, Math.min(1, (at - end) / 6000)) : 0;
  return {
    acknowledging: !leaving,
    progress,
    lightLevel: leaving ? (reducedMotion ? .25 :  .8 - .55 * departure) : .9,
    reaction: leaving && departure >= .5 ? "disperse" : "applause",
    crowdRetention: leaving ? 1 - .65 * departure : 1,
  };
}
