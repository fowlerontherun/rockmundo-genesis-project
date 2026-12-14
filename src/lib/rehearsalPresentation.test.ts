import { describe, expect, it } from "vitest";
import { partitionRehearsals, rehearsalStatusLabel } from "./rehearsalPresentation";
const row = (status: string) => ({ status, scheduled_start: "2026-12-01T10:00:00Z", scheduled_end: "2026-12-01T11:00:00Z" });
describe("rehearsal presentation", () => {
  it("keeps overdue scheduled and running sessions out of completed totals", () => {
    const result = partitionRehearsals([row("scheduled"), row("in_progress"), row("completed")]);
    expect(result.active).toHaveLength(2);
    expect(result.completed).toHaveLength(1);
    expect(result.history).toHaveLength(1);
  });
  it("retains failed and cancelled sessions in history without counting them as completed", () => {
    const result = partitionRehearsals([row("failed"), row("cancelled"), row("missed")]);
    expect(result.history).toHaveLength(3);
    expect(result.completed).toHaveLength(0);
    expect(result.active).toHaveLength(0);
  });
  it("labels overdue sessions awaiting outcome", () => expect(rehearsalStatusLabel(row("in_progress"), Date.parse("2026-12-01T12:00:00Z"))).toBe("Awaiting outcome"));
});
