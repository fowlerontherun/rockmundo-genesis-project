import { describe, expect, it } from "vitest";
import { canRequestInitialAudio } from "../../../supabase/functions/_shared/recordingAudioEligibility";

describe("initial audio after recording settlement", () => {
  it("recognizes both database defaults for an unstarted recording", () => {
    for (const status of [null, "pending"]) {
      expect(canRequestInitialAudio({ audio_url: null, audio_generation_status: status })).toBe(true);
    }
  });

  it("never treats a missing read or existing audio as a new request", () => {
    for (const row of [null, {}, { audio_url: null }, { audio_generation_status: "pending" },
      { audio_url: "saved.wav", audio_generation_status: null }]) {
      expect(canRequestInitialAudio(row)).toBe(false);
    }
  });

  it.each(["failed", "generating", "queued", "completed", "unknown"])("does not automatically restart %s audio", status => {
    expect(canRequestInitialAudio({ audio_url: null, audio_generation_status: status })).toBe(false);
  });
});
