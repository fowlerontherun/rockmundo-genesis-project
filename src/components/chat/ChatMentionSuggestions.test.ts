import { describe, expect, it } from "vitest";
import { displayChatMentions, mentionToken } from "./ChatMentionSuggestions";
const id = "12345678-1234-1234-1234-123456789abc";
describe("chat mention formatting", () => {
  it("renders selected mentions without exposing raw identifiers", () => {
    expect(displayChatMentions(mentionToken({profile_id: id, displayName: "Rock Runner"}))).toBe("@Rock Runner");
  });
  it("sanitizes delimiters and preserves ordinary names", () => {
    expect(displayChatMentions(mentionToken({profile_id: id, displayName: "Runner [UK]"}))).toBe("@Runner  UK ");
  });
  it("leaves ordinary text and malformed references alone", () => {
    expect(displayChatMentions("Hey @Runner @[name](bad)")).toBe("Hey @Runner @[name](bad)");
  });
});
