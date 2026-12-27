// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useChatFollowBottom } from "../chatHistory";

function makeViewport() {
  const root = document.createElement("div");
  const viewport = document.createElement("div");
  viewport.setAttribute("data-radix-scroll-area-viewport", "");
  Object.defineProperty(viewport, "scrollHeight", { configurable: true, value: 1000 });
  Object.defineProperty(viewport, "clientHeight", { configurable: true, value: 200 });
  root.appendChild(viewport);
  return { viewport, ref: { current: root } };
}

describe("chat follow bottom", () => {
  it("follows new messages until the player scrolls back, then offers a manual jump", () => {
    const { viewport, ref } = makeViewport();
    const { result, rerender } = renderHook(
      ({ id }) => useChatFollowBottom(ref, "world:character", id),
      { initialProps: { id: "first" } },
    );
    expect(viewport.scrollTop).toBe(1000);
    act(() => {
      viewport.scrollTop = 100;
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(result.current.isFollowing).toBe(false);
    rerender({ id: "second" });
    expect(viewport.scrollTop).toBe(100);
    expect(result.current.hasNewMessages).toBe(true);
    act(() => result.current.jumpToLatest());
    expect(viewport.scrollTop).toBe(1000);
    expect(result.current.isFollowing).toBe(true);
    expect(result.current.hasNewMessages).toBe(false);
  });

  it("resets unread and follow state on a room or character change", () => {
    const { viewport, ref } = makeViewport();
    const { result, rerender } = renderHook(
      ({ scope, id }) => useChatFollowBottom(ref, scope, id),
      { initialProps: { scope: "world:a", id: "first" } },
    );
    act(() => {
      viewport.scrollTop = 0;
      viewport.dispatchEvent(new Event("scroll"));
    });
    rerender({ scope: "world:a", id: "second" });
    expect(result.current.hasNewMessages).toBe(true);
    rerender({ scope: "band:b", id: "other" });
    expect(result.current.hasNewMessages).toBe(false);
    expect(result.current.isFollowing).toBe(true);
    expect(viewport.scrollTop).toBe(1000);
  });
});
