import { describe, expect, it } from "vitest";
import { resolveDirectMessagePeer } from "./resolveDirectMessagePeer";
describe("relationship direct-message dialog identity", () => {
  it("resolves only a two-character pair containing the current profile", () => {
    expect(resolveDirectMessagePeer("dm:a:b","a",true)).toBe("b");
    expect(resolveDirectMessagePeer("dm:a:b","b",true)).toBe("a");
  });
  it.each(["dm:a:b","dm:a:b:c","dm:a:a","dm:a:","dm::a","a:b","dm:a"])("rejects stale or malformed pair %s", channel => {
    expect(resolveDirectMessagePeer(channel,"c",true)).toBeNull();
  });
  it.each(["dm:a:a","dm:a:","dm:a:b:c","dm::a","dm:a"])("rejects malformed pair even when it includes the active profile: %s", channel => {
    expect(resolveDirectMessagePeer(channel,"a",true)).toBeNull();
  });
  it("rejects stale account and missing active profile", () => {
    expect(resolveDirectMessagePeer("dm:a:b","a",false)).toBeNull();
    expect(resolveDirectMessagePeer("dm:a:b",null,true)).toBeNull();
  });
});
