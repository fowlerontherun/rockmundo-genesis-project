import { describe, expect, it } from "vitest";
import { releaseIdsInChat } from "./ChatReleaseShare";
const a = "12345678-1234-1234-1234-123456789abc";
const b = "12345678-1234-1234-1234-123456789def";
const c = "12345678-1234-1234-1234-123456789aaa";
describe("chat release sharing", () => {
  it("recognizes internal release references", () => {
    expect(releaseIdsInChat("Listen to /release/" + a)).toEqual([a]);
  });
  it("deduplicates and caps cards per message", () => {
    expect(releaseIdsInChat([a,a,b,c].map(id => "/release/" + id).join(" "))).toEqual([a,b]);
  });
  it("rejects malformed or external URLs", () => {
    expect(releaseIdsInChat("https://example.com/release/" + a + " /release/bad")).toEqual([]);
  });
});
