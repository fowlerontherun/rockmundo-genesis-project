import { describe, expect, it } from "vitest";
import { getCompanionNavSection, getMobileDestination, getMobileRouteMeta, mobileRouteAuditSummary, resolveCompanionPath, resolveNotificationActionPath } from "./routeRegistry";
describe("mobile route registry", () => {
  it("only exposes the supported companion destinations", () => {
    expect(getMobileRouteMeta("/mobile")?.bottomNav).toBe("schedule");
    expect(getMobileRouteMeta("/mobile/inbox")?.bottomNav).toBe("inbox");
    expect(getMobileRouteMeta("/mobile/chat")?.bottomNav).toBe("chat");
    expect(getMobileRouteMeta("/mobile/social-checkin")?.bottomNav).toBe("chat");
    expect(getMobileRouteMeta("/mobile/progression")?.bottomNav).toBe("progression");
    expect(getMobileRouteMeta("/mobile/education")?.bottomNav).toBe("education");
    expect(getMobileRouteMeta("/mobile/university/uni-123")?.bottomNav).toBe("education");
    expect(getMobileRouteMeta("/mobile/festivals")?.section).toBe("festivals");
    expect(getMobileRouteMeta("/mobile/festivals/summer-fest")?.bottomNav).toBe("schedule");
    expect(getMobileRouteMeta("/mobile/conversation/1234")?.bottomNav).toBe("chat");
    for (const path of ["/mobile/results", "/mobile/band", "/mobile/gig-day", "/mobile/music-progress", "/mobile/feedback", "/mobile/share", "/mobile/alerts", "/mobile/money", "/mobile/charts", "/mobile/songs", "/mobile/health", "/mobile/travel"]) {
      expect(getMobileRouteMeta(path)?.bottomNav).toBe("schedule");
    }
    expect(getMobileRouteMeta("/mobile/world")).toBeUndefined();
  });
  it("contains unsupported actions back to schedule", () => {
    expect(resolveCompanionPath("/travel")).toBe("/mobile");
    expect(resolveCompanionPath("/twaater")).toBe("/mobile");
    expect(resolveCompanionPath("/inbox")).toBe("/mobile/inbox");
    expect(resolveCompanionPath("/skills")).toBe("/mobile/progression");
    expect(resolveCompanionPath("/education")).toBe("/mobile/education");
    expect(resolveCompanionPath("/university/uni-123")).toBe("/mobile/university/uni-123");
    expect(resolveCompanionPath("/world/festivals")).toBe("/mobile/festivals");
    expect(resolveCompanionPath("/world/festivals/summer-fest")).toBe("/mobile/festivals/summer-fest");
    expect(resolveCompanionPath("/mobile/results")).toBe("/mobile/results");
    expect(resolveCompanionPath("/mobile/band")).toBe("/mobile/band");
    expect(resolveCompanionPath("/mobile/gig-day")).toBe("/mobile/gig-day");
    expect(resolveCompanionPath("/mobile/music-progress")).toBe("/mobile/music-progress");
    expect(resolveCompanionPath("/mobile/social-checkin")).toBe("/mobile/social-checkin");
    expect(resolveCompanionPath("/band/manager")).toBe("/mobile");
    expect(resolveCompanionPath("/mobile/feedback")).toBe("/mobile/feedback");
    expect(resolveCompanionPath("/mobile/share")).toBe("/mobile/share");
    expect(resolveCompanionPath("/mobile/alerts")).toBe("/mobile/alerts");
    expect(resolveCompanionPath("/mobile/money")).toBe("/mobile/money");
    expect(resolveCompanionPath("/mobile/charts")).toBe("/mobile/charts");
    expect(resolveCompanionPath("/mobile/conversation/123e4567-e89b-12d3-a456-426614174000")).toBe("/mobile/conversation/123e4567-e89b-12d3-a456-426614174000");
    expect(resolveCompanionPath("/mobile/conversation/unsafe")).toBe("/mobile");
  });
  it("opens real in-game notification actions instead of schedule", () => {
    expect(resolveNotificationActionPath("/festivals?tab=offers")).toBe("/festivals?tab=offers");
    expect(resolveNotificationActionPath("/band/members?recruitedBand=abc")).toBe("/band/members?recruitedBand=abc");
    expect(resolveNotificationActionPath("/band/manager?tab=gigs")).toBe("/band/manager?tab=gigs");
    expect(resolveNotificationActionPath("/mobile/band")).toBe("/mobile/band");
    expect(resolveNotificationActionPath("/mobile/gig-day")).toBe("/mobile/gig-day");
    expect(resolveNotificationActionPath("/mobile/music-progress")).toBe("/mobile/music-progress");
    expect(resolveNotificationActionPath("/mobile/social-checkin")).toBe("/mobile/social-checkin");
    expect(resolveNotificationActionPath("/gig-booking")).toBe("/gig-booking");
    expect(resolveNotificationActionPath("/twaater")).toBe("/twaater");
    expect(resolveNotificationActionPath("/skills")).toBe("/mobile/progression");
    expect(resolveNotificationActionPath("/education?tab=find&method=books")).toBe("/mobile/education?tab=find&method=books");
    expect(resolveNotificationActionPath("/university/uni-123")).toBe("/mobile/university/uni-123");
    expect(resolveNotificationActionPath("/world/festivals/summer-fest?tab=lineup")).toBe("/mobile/festivals/summer-fest?tab=lineup");
    expect(resolveNotificationActionPath("https://evil.example/path")).toBeNull();
    expect(resolveNotificationActionPath("//evil.example/path")).toBeNull();
  });
  it("reports the reduced scope", () => {
    expect(mobileRouteAuditSummary.authenticatedRoutesAudited).toBe(22);
    expect(mobileRouteAuditSummary.dedicatedMobilePatterns).toBe(22);
    expect(mobileRouteAuditSummary.containedFallbackPatterns).toBe(0);
    expect(getMobileDestination("/unknown")).toBe("schedule");
  });
});

describe("notification destination integrity", () => {
  it("preserves query and fragment on companion links", () => {
    expect(resolveNotificationActionPath("/inbox?message=123#details")).toBe("/mobile/inbox?message=123#details");
    expect(resolveNotificationActionPath("/mobile/gig-day?gig=abc#travel")).toBe("/mobile/gig-day?gig=abc#travel");
    expect(resolveNotificationActionPath("/education#books")).toBe("/mobile/education#books");
  });
  it("rejects unrecognised mobile actions and unsafe paths", () => {
    expect(resolveNotificationActionPath("/mobile/unknown")).toBeNull();
    expect(resolveNotificationActionPath("/mobile/conversation/unsafe")).toBeNull();
    expect(resolveNotificationActionPath("/\t/evil.example")).toBeNull();
  });
});


describe("V2 companion navigation", () => {
  it("matches all dedicated companion sections, including trailing slash variants", () => {
    for (const path of ["/mobile", "/mobile/alerts", "/mobile/", "/mobile/health", "/mobile/travel"]) expect(getCompanionNavSection(path)).toBe("schedule");
    for (const path of ["/mobile/music-progress", "/mobile/band/", "/mobile/gig-day", "/mobile/results", "/mobile/charts", "/mobile/songs"]) expect(getCompanionNavSection(path)).toBe("music");
    for (const path of ["/mobile/progression", "/mobile/education", "/mobile/university/uni-123", "/mobile/money"]) expect(getCompanionNavSection(path)).toBe("career");
    for (const path of ["/mobile/chat", "/mobile/inbox", "/mobile/share/", "/mobile/social-checkin", "/mobile/conversation/1234"]) expect(getCompanionNavSection(path)).toBe("social");
    for (const path of ["/mobile/festivals", "/mobile/festivals/summer", "/mobile/feedback"]) expect(getCompanionNavSection(path)).toBe("more");
  });
  it("does not send desktop-only booking notifications to an unrelated schedule", () => {
    expect(resolveNotificationActionPath("/booking/work?job=123")).toBe("/booking/work?job=123");
    expect(resolveNotificationActionPath("/booking/songwriting")).toBe("/booking/songwriting");
    expect(resolveNotificationActionPath("/booking/education")).toBe("/mobile/education");
  });
});
