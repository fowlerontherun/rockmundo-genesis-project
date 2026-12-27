// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const channel = { on: vi.fn(), subscribe: vi.fn() };
  return { channel, createChannel: vi.fn(() => channel), removeChannel: vi.fn() };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { channel: mocks.createChannel, removeChannel: mocks.removeChannel },
}));

import { subscribeChatRoomRefresh } from "../chatRoomRefresh";

beforeEach(() => {
  mocks.channel.on.mockReturnValue(mocks.channel);
  mocks.channel.subscribe.mockReturnValue(mocks.channel);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("shared realtime chat connection", () => {
  it("shares status and transport across room consumers and cleans up the final subscriber", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const refreshA = vi.fn(), refreshB = vi.fn(), stateA = vi.fn(), stateB = vi.fn();
    const stopA = subscribeChatRoomRefresh("profile-a", "world", refreshA, stateA);
    const stopB = subscribeChatRoomRefresh("profile-a", "world", refreshB, stateB);
    try {
      expect(mocks.createChannel).toHaveBeenCalledTimes(1);
      expect(stateA).toHaveBeenLastCalledWith("connecting");
      const status = mocks.channel.subscribe.mock.calls[0][0];
      status("SUBSCRIBED");
      expect(stateA).toHaveBeenLastCalledWith("live");
      expect(stateB).toHaveBeenLastCalledWith("live");
      expect(refreshA).toHaveBeenCalledWith(false);
      status("CHANNEL_ERROR");
      expect(stateB).toHaveBeenLastCalledWith("reconnecting");
      stopA();
      expect(mocks.removeChannel).not.toHaveBeenCalled();
      status("SUBSCRIBED");
      expect(stateB).toHaveBeenLastCalledWith("live");
      expect(stateA).toHaveBeenLastCalledWith("reconnecting");
    } finally { stopA(); stopB(); }
    expect(mocks.removeChannel).toHaveBeenCalledTimes(1);
  });

  it("reports offline and refreshes after returning online without polling hidden tabs", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const refresh = vi.fn(), state = vi.fn();
    const stop = subscribeChatRoomRefresh("profile-b", "help", refresh, state);
    try {
      const status = mocks.channel.subscribe.mock.calls[0][0];
      status("SUBSCRIBED");
      online.mockReturnValue(false);
      window.dispatchEvent(new Event("offline"));
      expect(state).toHaveBeenLastCalledWith("offline");
      refresh.mockClear();
      online.mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
      expect(state).toHaveBeenLastCalledWith("reconnecting");
      expect(refresh).toHaveBeenCalledWith(false);
      refresh.mockClear();
      visibility.mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      status("SUBSCRIBED");
      expect(refresh).not.toHaveBeenCalled();
      visibility.mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
      expect(refresh).toHaveBeenCalledWith(false);
    } finally { stop(); }
  });
});

it("ignores queued inserts and late subscription callbacks while offline", () => {
  vi.useFakeTimers();
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  const refresh = vi.fn(), state = vi.fn();
  const stop = subscribeChatRoomRefresh("profile-c", "world", refresh, state);
  try {
    const insert = mocks.channel.on.mock.calls[0][2];
    const status = mocks.channel.subscribe.mock.calls[0][0];
    insert();
    online.mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    status("SUBSCRIBED");
    vi.advanceTimersByTime(16000);
    expect(refresh).not.toHaveBeenCalled();
    expect(state).toHaveBeenLastCalledWith("offline");
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    expect(state).toHaveBeenLastCalledWith("reconnecting");
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith(false);
    status("SUBSCRIBED");
    expect(state).toHaveBeenLastCalledWith("live");
  } finally {
    stop();
    vi.useRealTimers();
  }
});
