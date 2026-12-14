import { describe, expect, it } from "vitest";
import { chatErrorMessage } from "./chatErrorMessage";
describe("chatErrorMessage", () => {
  it("explains rate limits from database error objects", () => expect(chatErrorMessage({message:"Too many social actions. Please wait before trying again."},"fallback")).toContain("Wait a moment"));
  it("explains duplicate cooldown", () => expect(chatErrorMessage(new Error("Please wait before repeating the same message"),"fallback")).toContain("five seconds"));
  it("explains expired membership", () => expect(chatErrorMessage(new Error("conversation_membership_expired"),"fallback")).toContain("no longer available"));
  it("does not expose unknown backend details", () => expect(chatErrorMessage({message:"internal relation name"},"Try again")).toBe("Try again"));
});
