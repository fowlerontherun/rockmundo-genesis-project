import { describe, expect, it } from "vitest";
import { MUSIC_GENRES } from "@/data/genres";
import { buildInitialMusicalProfile, canSaveMusicalProfile, emptyMusicalProfileDraft, MAX_SETUP_GENRES, SETUP_INSTRUMENTS, toggleSetupGenre } from "./musicalProfileSetup";

const valid = () => ({ ...emptyMusicalProfileDraft(), primary: SETUP_INSTRUMENTS[0], genres: [MUSIC_GENRES[0]] });

describe("first musical profile setup", () => {
  it("starts with all sharing and availability choices off", () => {
    expect(emptyMusicalProfileDraft()).toMatchObject({ publish: false, lookingForBand: false, lookingForMembers: false, collaboration: false });
    expect(canSaveMusicalProfile(emptyMusicalProfileDraft())).toBe(false);
  });
  it("saves privately without exposing location or activity", () => {
    expect(buildInitialMusicalProfile("profile-a", valid())).toMatchObject({
      profile_id: "profile-a", visibility: "private", show_city: false,
      show_online_status: false, show_last_active: false, show_schedule_availability: false,
      show_career_history: false, show_activity: false, show_employment: false, show_achievements: false,
    });
  });
  it("publishes only through explicit opt-in while keeping other privacy choices off", () => {
    const result = buildInitialMusicalProfile("profile-a", { ...valid(), publish: true, lookingForBand: true, collaboration: true });
    expect(result).toMatchObject({ visibility: "public", looking_for_band: true, available_for_collaboration: true, looking_for_members: false, show_city: false, show_online_status: false });
  });
  it("saves an optional distinct secondary instrument", () => {
    expect(buildInitialMusicalProfile("profile-a", { ...valid(), secondary: SETUP_INSTRUMENTS[1] }).secondary_instruments).toEqual([SETUP_INSTRUMENTS[1]]);
  });
  it("rejects duplicate, missing or unknown instruments", () => {
    expect(canSaveMusicalProfile({ ...valid(), secondary: SETUP_INSTRUMENTS[0] })).toBe(false);
    expect(canSaveMusicalProfile({ ...valid(), primary: "" })).toBe(false);
    expect(canSaveMusicalProfile({ ...valid(), primary: "unknown instrument" })).toBe(false);
  });
  it("rejects empty, duplicated and unknown genres", () => {
    expect(canSaveMusicalProfile({ ...valid(), genres: [] })).toBe(false);
    expect(canSaveMusicalProfile({ ...valid(), genres: [MUSIC_GENRES[0], MUSIC_GENRES[0]] })).toBe(false);
    expect(canSaveMusicalProfile({ ...valid(), genres: ["unknown genre"] })).toBe(false);
  });
  it("limits genres and allows removing a selected genre", () => {
    const genres = MUSIC_GENRES.slice(0, MAX_SETUP_GENRES);
    expect(toggleSetupGenre(genres, MUSIC_GENRES[MAX_SETUP_GENRES])).toEqual(genres);
    expect(toggleSetupGenre(genres, genres[0])).toEqual(genres.slice(1));
    expect(toggleSetupGenre([], "unknown genre")).toEqual([]);
  });
  it("does not create a payload without a character", () => {
    expect(() => buildInitialMusicalProfile("", valid())).toThrow();
  });
});
