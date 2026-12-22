import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMobileDaySchedule } from "./useMobileDaySchedule";

type Result = { data: unknown[] | null; error: unknown };
const mock = vi.hoisted(() => ({
  query: vi.fn(),
  start: vi.fn(),
  travel: vi.fn(),
  university: vi.fn(),
  festivals: vi.fn(),
  online: true,
}));

vi.mock("./useMobileOnline", () => ({ useMobileOnline: () => mock.online, isMobileOnline: () => mock.online }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown) => { mock.query(options); return {}; },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const builder = {
        select: () => builder, eq: () => builder, lt: () => builder,
        gt: () => builder, gte: () => builder, in: () => builder,
        is: () => builder, neq: () => builder, order: () => builder,
        then: (resolve: (result: Result) => unknown, reject: (error: unknown) => unknown) =>
          Promise.resolve(mock.start(table)).then(resolve, reject),
      };
      return builder;
    },
  },
}));
vi.mock("@/services/scheduleSources", () => ({
  fetchCharacterTravelForDay: (...args: unknown[]) => mock.travel(...args),
  fetchEnrolledUniversityClasses: (...args: unknown[]) => mock.university(...args),
}));
vi.mock("@/features/festivals/appearances/bandFestivalAppearances", () => ({
  fetchMyBandFestivalAppearances: () => mock.festivals(),
  appearanceOnLocalDay: () => true,
  festivalAppearanceAsActivity: vi.fn(),
}));
vi.mock("@/utils/bandActivityScheduling", () => ({
  withoutDuplicateBandScheduleActivities: (activities: unknown[]) => activities,
}));
vi.mock("@/utils/scheduleVisibility", () => ({
  mergeCharacterTravel: (activities: unknown[]) => activities,
  projectUniversityClasses: () => [],
}));

const empty = { data: [], error: null };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
const day = new Date(2026, 11, 1, 12);
function queryFor(userId = "account-a", profileId = "character-a") {
  const { unmount } = renderHook(() => useMobileDaySchedule(day, userId, profileId));
  unmount();
  return mock.query.mock.calls.at(-1)![0] as {
    queryKey: unknown[];
    queryFn: () => Promise<{ activities: unknown[]; warnings: string[]; coreScheduleAvailable: boolean }>;
  };
}

describe("mobile schedule loading orchestration", () => {
  beforeEach(() => {
    mock.online = true;
    mock.query.mockClear();
    mock.start.mockReset().mockResolvedValue(empty);
    mock.travel.mockReset().mockResolvedValue([]);
    mock.university.mockReset().mockResolvedValue({ enrollments: [], campusTimeZones: {} });
    mock.festivals.mockReset().mockResolvedValue([]);
  });

  it("starts independent reads immediately and band reads as soon as membership resolves", async () => {
    const core = deferred<Result>();
    const membership = deferred<Result>();
    mock.start.mockImplementation((table: string) => table === "player_scheduled_activities" ? core.promise
      : table === "band_members" ? membership.promise : Promise.resolve(empty));
    const pending = queryFor().queryFn();
    await vi.waitFor(() => {
      expect(mock.start).toHaveBeenCalledWith("player_scheduled_activities");
      expect(mock.start).toHaveBeenCalledWith("profile_activity_statuses");
      expect(mock.start).toHaveBeenCalledWith("band_members");
      expect(mock.start.mock.calls.filter(([table]) => table === "recording_sessions")).toHaveLength(2);
      expect(mock.travel).toHaveBeenCalledTimes(1);
      expect(mock.university).toHaveBeenCalledTimes(1);
    });
    expect(mock.start).not.toHaveBeenCalledWith("gigs");
    expect(mock.festivals).not.toHaveBeenCalled();
    membership.resolve({ data: [{ band_id: "band-a", travels_with_band: true }], error: null });
    await vi.waitFor(() => {
      expect(mock.start).toHaveBeenCalledWith("gigs");
      expect(mock.start).toHaveBeenCalledWith("tour_travel_legs");
      expect(mock.festivals).toHaveBeenCalledTimes(1);
    });
    core.resolve(empty);
    await expect(pending).resolves.toEqual({ activities: [], warnings: [], coreScheduleAvailable: true });
  });

  it("keeps failures isolated and avoids band reads when membership fails", async () => {
    mock.start.mockImplementation((table: string) => Promise.resolve(
      table === "band_members" || table === "player_scheduled_activities"
        ? { data: null, error: new Error("unavailable") } : empty));
    mock.travel.mockRejectedValue(new Error("travel unavailable"));
    const result = await queryFor().queryFn();
    expect(result).toEqual({ activities: [], warnings: ["band membership", "core schedule", "travel history"], coreScheduleAvailable: false });
    expect(mock.start).not.toHaveBeenCalledWith("gigs");
    expect(mock.festivals).not.toHaveBeenCalled();
    expect(mock.university).toHaveBeenCalledTimes(1);
  });

  it("retains valid core bookings when a supplementary source fails", async () => {
    const booking = {
      id: "practice-1", profile_id: "character-a", user_id: "account-a",
      activity_type: "skill_practice", status: "scheduled", title: "Guitar practice",
      scheduled_start: new Date(2026, 11, 1, 10).toISOString(),
      scheduled_end: new Date(2026, 11, 1, 11).toISOString(),
    };
    mock.start.mockImplementation((table: string) => Promise.resolve(
      table === "player_scheduled_activities" ? { data: [booking], error: null } : empty));
    mock.university.mockRejectedValue(new Error("classes unavailable"));
    expect(await queryFor().queryFn()).toEqual({
      activities: [booking], warnings: ["university classes"], coreScheduleAvailable: true,
    });
  });

  it("does not replace a cached snapshot with fallback rows after losing connection", async () => {
    const core = deferred<Result>();
    mock.start.mockImplementation((table: string) => table === "player_scheduled_activities" ? core.promise : Promise.resolve(empty));
    const pending = queryFor().queryFn();
    mock.online = false;
    core.resolve({ data: null, error: new Error("offline") });
    await expect(pending).rejects.toThrow("Connection lost while loading schedule.");
  });

  it("does not reuse a cache key across accounts or characters", () => {
    const original = queryFor().queryKey;
    expect(queryFor("account-b").queryKey).not.toEqual(original);
    expect(queryFor("account-a", "character-b").queryKey).not.toEqual(original);
    expect(original.slice(0, 2)).toEqual(["mobile-day-schedule", "character-a"]);
  });
});
