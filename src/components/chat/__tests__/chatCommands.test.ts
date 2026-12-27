import { describe, expect, it } from "vitest";
import { CHAT_COMMANDS, parseChatCommand, suggestChatCommands } from "../chatCommands";

describe("MMO chat commands", () => {
  it("recognizes all advertised commands case-insensitively", () => {
    for (const command of CHAT_COMMANDS) {
      expect(parseChatCommand(command.command)).toBe(command.action);
      expect(parseChatCommand("  " + command.command.toUpperCase() + "  ")).toBe(command.action);
    }
  });

  it("does not intercept share links, unknown commands, or messages containing commands", () => {
    for (const value of ["", "/", "/unknown", "/world/festivals/summer", "/world hello", "Check /band", "https://rockmundo.uk/world/festivals/summer", "/world\nHello"]) {
      expect(parseChatCommand(value)).toBeNull();
    }
  });

  it("provides matching suggestions for slash prefixes only", () => {
    expect(suggestChatCommands("/")).toHaveLength(CHAT_COMMANDS.length);
    expect(suggestChatCommands("/W").map(item => item.command)).toEqual(["/world"]);
    expect(suggestChatCommands("/b").map(item => item.command)).toEqual(["/band"]);
    expect(suggestChatCommands("/unknown")).toEqual([]);
    expect(suggestChatCommands("/world/festivals")).toEqual([]);
    expect(suggestChatCommands("hello /w")).toEqual([]);
    expect(suggestChatCommands("/world hello")).toEqual([]);
  });
});
