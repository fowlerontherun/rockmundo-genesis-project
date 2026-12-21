import { describe,it,expect } from "vitest";
import { matchesConversationSearch,inboxDisplayCount,recordedShareMetric,savedAvatarPreview } from "./socialPresentation";
describe("social presentation",()=>{
 it("searches only supplied participant fields, ignoring missing and non-string data",()=>{
 expect(matchesConversationSearch("  ALICE ",["Alice","@rock"])).toBe(true);
 expect(matchesConversationSearch("rock",[null,"@Rock"])).toBe(true);
 expect(matchesConversationSearch("private",[undefined,12])).toBe(false);
 expect(matchesConversationSearch(" ",[])).toBe(true);
 });
 it("does not display incomplete or invalid unread totals as zero",()=>{
 expect(inboxDisplayCount(0,true)).toBe("0");
 expect(inboxDisplayCount(4,false)).toBe("—");
 expect(inboxDisplayCount(-1,true)).toBe("—");
 expect(inboxDisplayCount(NaN,true)).toBe("—");
 });
 it("preserves real zero metrics and only previews captured PNGs",()=>{
 expect(recordedShareMetric(0)).toBe("0");
 expect(recordedShareMetric(null)).toBe("—");
 expect(savedAvatarPreview("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
 expect(savedAvatarPreview("data:image/svg+xml;base64,AAAA")).toBeUndefined();
 expect(savedAvatarPreview("https://example.com/avatar.png")).toBeUndefined();
 });
});
