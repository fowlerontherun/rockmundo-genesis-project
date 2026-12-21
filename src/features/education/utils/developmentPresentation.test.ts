import { describe, expect, it } from "vitest";
import { learningProgressLabel, learningProgressPercent, residencyDateLabel, classWindowUtcLabel, recordedStudyProgress } from "./developmentPresentation";
const base = {is_unlocked:true,is_max_level:false,current_level:2,xp_into_level:0,xp_required_for_next_level:100,progress_percent:0};
describe("development presentation", () => {
  it("matches the UTC attendance window including midnight", () => {
    expect(classWindowUtcLabel(10,14)).toBe("10:00–14:00 UTC");
    expect(classWindowUtcLabel(23,24)).toBe("23:00–24:00 UTC");
    expect(classWindowUtcLabel(NaN,14)).toBe("Class time unavailable");
  });
  it("does not fabricate study completion from missing duration", () => {
    expect(recordedStudyProgress(0,10)).toBe(0);
    expect(recordedStudyProgress(3,10)).toBe(30);
    expect(recordedStudyProgress(12,10)).toBe(100);
    expect(recordedStudyProgress(3,null)).toBeNull();
    expect(recordedStudyProgress(null,10)).toBeNull();
    expect(recordedStudyProgress(3,0)).toBeNull();
  });
  it("preserves zero and does not show XP for unlearned skills", () => {
    expect(learningProgressLabel(base,10)).toBe("0 / 100 XP");
    expect(learningProgressPercent(base,10)).toBe(0);
    expect(learningProgressLabel({...base,is_unlocked:false},10)).toBe("Not learned");
    expect(learningProgressPercent({...base,is_unlocked:false},10)).toBeNull();
  });
  it("distinguishes a known cap from missing XP requirements", () => {
    const missing={...base,is_max_level:true,xp_required_for_next_level:null};
    expect(learningProgressLabel(missing,10)).toBe("XP requirement unavailable");
    expect(learningProgressPercent(missing,10)).toBeNull();
    expect(learningProgressLabel({...missing,current_level:10},10)).toBe("Maximum level");
    expect(learningProgressPercent({...missing,current_level:10},10)).toBe(100);
  });
  it("shows actual residency boundaries in UTC and handles missing dates", () => {
    expect(residencyDateLabel("2026-12-01T00:00:00Z","2027-01-01T00:00:00Z")).toBe("1 Dec 2026 – 1 Jan 2027 (UTC, end exclusive)");
    expect(residencyDateLabel(null,"invalid")).toBe("Residency end unavailable");
  });
});
