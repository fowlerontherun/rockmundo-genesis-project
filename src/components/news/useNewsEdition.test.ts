import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useNewsEdition } from "./useNewsEdition";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("advances at midnight, suspends while hidden and catches up on return", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59));
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const { result, unmount } = renderHook(useNewsEdition);
  const next = result.current.tomorrowStart;
  act(() => vi.advanceTimersByTime(1000));
  expect(result.current.todayStart).toBe(next);
  hidden.mockReturnValue(true);
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(vi.getTimerCount()).toBe(0);
  vi.setSystemTime(new Date(2027, 0, 4, 9));
  hidden.mockReturnValue(false);
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(result.current.todayStart).toBe(new Date(2027, 0, 4).toISOString());
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
