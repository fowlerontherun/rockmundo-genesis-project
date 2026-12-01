import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMobileForeground, useMobileVisibleClock } from "./useMobileForeground";

describe("mobile foreground lifecycle", () => {
  let visibility: DocumentVisibilityState;
  let online: boolean;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T20:00:00Z"));
    visibility = "visible";
    online = true;
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  function setVisibility(value: DocumentVisibilityState) {
    act(() => { visibility = value; document.dispatchEvent(new Event("visibilitychange")); });
  }
  function setOnline(value: boolean) {
    act(() => { online = value; window.dispatchEvent(new Event(value ? "online" : "offline")); });
  }

  it("stops local clock ticks while hidden and catches up immediately on return", () => {
    const { result, unmount } = renderHook(() => useMobileVisibleClock(30_000));
    const start = result.current.getTime();
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(result.current.getTime()).toBe(start + 30_000);
    setVisibility("hidden");
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(result.current.getTime()).toBe(start + 30_000);
    setVisibility("visible");
    expect(result.current.getTime()).toBe(start + 150_000);
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(result.current.getTime()).toBe(start + 180_000);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not run a timer when the caller disables the clock", () => {
    const { result, rerender, unmount } = renderHook(({ enabled }) => useMobileVisibleClock(30_000, enabled), { initialProps: { enabled: false } });
    const start = result.current.getTime();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current.getTime()).toBe(start);
    rerender({ enabled: true });
    expect(result.current.getTime()).toBe(start + 60_000);
    rerender({ enabled: false });
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current.getTime()).toBe(start + 60_000);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("requires visibility and connectivity for foreground network activity", () => {
    const { result, unmount } = renderHook(() => useMobileForeground());
    expect(result.current).toBe(true);
    setVisibility("hidden");
    expect(result.current).toBe(false);
    setOnline(false);
    setVisibility("visible");
    expect(result.current).toBe(false);
    setOnline(true);
    expect(result.current).toBe(true);
    unmount();
  });
});
