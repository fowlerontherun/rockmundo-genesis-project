import { describe, expect, it } from "vitest";
import { resolveGigViewerShortcut } from "./gigViewerShortcuts";
const key = (value: string, extra: Partial<KeyboardEvent> = {}) => ({ key: value, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, defaultPrevented: false, ...extra });
describe("gig viewer shortcuts", () => {
  it.each([[" ", "play"], ["k", "play"], ["ArrowLeft", "previous"], ["ArrowRight", "next"], ["C", "camera"], ["h", "cinema"], ["f", "fullscreen"]])("maps %s to %s", (input, action) => expect(resolveGigViewerShortcut(key(input), false)).toBe(action));
  it("does not intercept interactive controls", () => expect(resolveGigViewerShortcut(key(" "), true)).toBeNull());
  it("does not intercept modified or repeated keys", () => {
    expect(resolveGigViewerShortcut(key("k", { ctrlKey: true }), false)).toBeNull();
    expect(resolveGigViewerShortcut(key("k", { repeat: true }), false)).toBeNull();
    expect(resolveGigViewerShortcut(key("k", { defaultPrevented: true }), false)).toBeNull();
  });
  it("leaves other keys alone", () => expect(resolveGigViewerShortcut(key("Tab"), false)).toBeNull());
});
