import { describe, expect, it } from "vitest";
import { getCompanyShiftAction } from "./companyShiftLifecycle";
const at = (h: number) => Date.UTC(2026,11,1,h);
const shift = { starts_at: new Date(at(10)).toISOString(), expires_at: new Date(at(22)).toISOString(), duration_hours: 4, status:"open", slots_filled:0, slots_total:1 };
const claim = {status:"claimed",claimed_at:new Date(at(9)).toISOString()};
describe("company shift lifecycle", () => {
  it("only accepts claims before start", () => {
    expect(getCompanyShiftAction(shift,undefined,at(9))).toBe("claim");
    expect(getCompanyShiftAction(shift,undefined,at(10))).toBe("closed");
  });
  it("waits for the scheduled end", () => {
    expect(getCompanyShiftAction(shift,claim,at(13))).toBe("waiting");
    expect(getCompanyShiftAction(shift,claim,at(14))).toBe("complete");
  });
  it("preserves expired or late claims for review", () => {
    expect(getCompanyShiftAction(shift,claim,at(23))).toBe("review");
    expect(getCompanyShiftAction(shift,{...claim,claimed_at:new Date(at(11)).toISOString()},at(14))).toBe("review");
  });
  it("allows retry only for an on-time verified unpaid completion", () => {
    expect(getCompanyShiftAction({...shift,status:"expired"},{...claim,status:"unpaid",completed_at:new Date(at(14)).toISOString()},at(23))).toBe("retry");
    expect(getCompanyShiftAction(shift,{...claim,status:"unpaid"},at(23))).toBe("review");
    expect(getCompanyShiftAction(shift,{...claim,status:"completed"},at(23))).toBe("paid");
  });
});
