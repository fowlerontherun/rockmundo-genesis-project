import { describe, expect, it } from "vitest";
import { manufacturingWindow, summarizeRecordingSessions } from "./productionPresentation";

describe("production presentation", () => {
  it("distinguishes missing session data from verified empty records", () => {
    expect(summarizeRecordingSessions(null).map(metric => metric.value)).toEqual([null, null, null]);
    expect(summarizeRecordingSessions([]).map(metric => metric.value)).toEqual([0, 0, 0]);
  });
  it("counts authoritative states without inferring completion from time", () => {
    expect(summarizeRecordingSessions([{status:"in_progress"}, {status:"scheduled"}, {status:"completed"}, {status:"cancelled"}, {status:"failed"}]).map(metric => metric.value)).toEqual([1, 1, 1]);
  });
  it("shows elapsed manufacturing time without asserting a release is ready", () => {
    const start = "2026-12-20T12:00:00Z", end = "2026-12-20T14:00:00Z";
    expect(manufacturingWindow(start, end, Date.parse("2026-12-20T13:00:00Z")).percent).toBe(50);
    expect(manufacturingWindow(start, end, Date.parse(end))).toEqual({percent:100, label:"Awaiting manufacturing status update"});
    expect(manufacturingWindow(end, start, Date.parse(end)).percent).toBeNull();
    expect(manufacturingWindow(null, end, Date.parse(end)).percent).toBeNull();
  });
});
