import { describe, expect, it, vi } from "vitest";
import { CrowdCueDelivery } from "./CrowdCueDelivery";

describe("crowd cue delivery", () => {
  it("records only successful starts and throttles retries after a failed start", async () => {
    const delivery = new CrowdCueDelivery();
    const start = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    expect(await delivery.deliver("entrance", 0, start)).toBe(false);
    expect(await delivery.deliver("entrance", 500, start)).toBe(false);
    expect(await delivery.deliver("entrance", 1000, start)).toBe(true);
    expect(await delivery.deliver("entrance", 2000, start)).toBe(false);
    expect(start).toHaveBeenCalledTimes(2);
  });
  it("deduplicates in-flight starts", async () => {
    const delivery = new CrowdCueDelivery();
    let finish!: (started: boolean) => void;
    const start = vi.fn(() => new Promise<boolean>(resolve => { finish = resolve; }));
    const first = delivery.deliver("entrance", 0, start);
    expect(delivery.hasPending()).toBe(true);
    expect(await delivery.deliver("entrance", 1500, start)).toBe(false);
    finish(true);
    expect(await first).toBe(true);
    expect(delivery.hasPending()).toBe(false);
    expect(start).toHaveBeenCalledOnce();
  });
  it("invalidates late completions after pause and preserves previously delivered cues", async () => {
    const delivery = new CrowdCueDelivery();
    expect(await delivery.deliver("previous", 0, async () => true)).toBe(true);
    let finish!: (started: boolean) => void;
    const first = delivery.deliver("current", 1000, () => new Promise(resolve => { finish = resolve; }));
    delivery.invalidate();
    expect(await delivery.deliver("current", 1000, async () => true)).toBe(true);
    finish(true);
    expect(await first).toBe(false);
    expect(await delivery.deliver("previous", 2000, async () => true)).toBe(false);
  });
  it("rewind allows a delivered cue to replay", async () => {
    const delivery = new CrowdCueDelivery();
    await delivery.deliver("entrance", 1000, async () => true);
    delivery.reset();
    expect(await delivery.deliver("entrance", 1000, async () => true)).toBe(true);
  });
  it("does not consume rejected playback or invalid timestamps", async () => {
    const delivery = new CrowdCueDelivery();
    const start = vi.fn().mockRejectedValueOnce(new Error("blocked")).mockResolvedValue(true);
    expect(await delivery.deliver("entrance", NaN, start)).toBe(false);
    expect(await delivery.deliver("entrance", 0, start)).toBe(false);
    expect(await delivery.deliver("entrance", 1000, start)).toBe(true);
    expect(start).toHaveBeenCalledTimes(2);
  });
});
