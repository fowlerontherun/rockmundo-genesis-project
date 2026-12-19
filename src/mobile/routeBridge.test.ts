import { describe, expect, it } from "vitest";
import { getMobileBridgeHref, getMobileBridgeTarget, mobileRouteBridge } from "./routeBridge";
describe("mobile route bridge", () => {
  it("bridges supported desktop functions to focused mobile screens", () => {
    expect(getMobileBridgeTarget("/schedule")).toBe("/mobile");
    expect(getMobileBridgeTarget("/booking/work")).toBe("/mobile?view=book");
    expect(getMobileBridgeTarget("/booking/education")).toBe("/mobile/education");
    expect(getMobileBridgeTarget("/inbox")).toBe("/mobile/inbox");
    expect(getMobileBridgeTarget("/social/chat")).toBe("/mobile/chat");
    expect(getMobileBridgeTarget("/skills")).toBe("/mobile/progression");
    expect(getMobileBridgeTarget("/education")).toBe("/mobile/education");
    expect(getMobileBridgeTarget("/university/uni-123")).toBe("/mobile/university/uni-123");
    expect(getMobileBridgeTarget("/world/festivals")).toBe("/mobile/festivals");
    expect(getMobileBridgeTarget("/world/festivals/summer-fest")).toBe("/mobile/festivals/summer-fest");
  });
  it("contains everything else at the schedule screen", () => {
    expect(getMobileBridgeTarget("/travel")).toBe("/mobile");
    expect(getMobileBridgeTarget("/twaater")).toBe("/mobile");
    expect(getMobileBridgeTarget("/career")).toBe("/mobile");
  });
  it("does not bridge mobile or public routes", () => {
    expect(getMobileBridgeTarget("/mobile/chat")).toBeNull();
    expect(getMobileBridgeTarget("/")).toBeNull();
    expect(getMobileBridgeTarget("/auth")).toBeNull();
  });
  it("preserves filters and anchors when bridging legacy URLs", () => {
    expect(getMobileBridgeHref({ pathname: "/schedule", search: "?day=2", hash: "#mobile-week-schedule" })).toBe("/mobile?day=2#mobile-week-schedule");
    expect(getMobileBridgeHref({ pathname: "/booking/work", search: "?activity=recovery", hash: "" })).toBe("/mobile?view=book&activity=recovery");
    expect(getMobileBridgeHref({ pathname: "/mobile", search: "", hash: "#mobile-week-schedule" })).toBeNull();
  });
  it("only targets mobile routes", () => { for (const [, target] of mobileRouteBridge) expect(target.startsWith("/mobile")).toBe(true); });
});
