import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MobileMusicProgress from "./MobileMusicProgress";

const mock = vi.hoisted(() => ({
  profileId: "character-a" as string | null,
  profileLoading: false,
  starter: { eligible: false } as import("@/hooks/useFirstSongStarterRewards").FirstSongStarterRewards,
  membershipError: false,
  bandIds: ["band-a"] as string[],
  projectsError: false,
  projects: [{ id: "writing-a", title: "My New Song", status: "writing", updated_at: "2026-12-01T12:00:00Z", music_progress: 1000, lyrics_progress: 500, sessions_completed: 2, estimated_sessions: 4, is_locked: false, song_id: null }, { id: "finished-a", title: "Written Song", status: "converted", updated_at: "2026-11-29T12:00:00Z", music_progress: 2000, lyrics_progress: 2000, sessions_completed: 4, estimated_sessions: 4, is_locked: false, song_id: "song-a" }],
  personalError: false,
  personalRecordings: [{ id: "session-a", status: "completed", band_id: null, profile_id: "character-a", scheduled_start: "2026-11-30T12:00:00Z", scheduled_end: "2026-11-30T14:00:00Z", completed_at: "2026-11-30T14:00:00Z", songs: { title: "My Recorded Track" } }],
  bandError: false,
  bandRecordings: [] as Array<{ id: string; status: string; band_id: string | null; profile_id: string | null; scheduled_start: string; scheduled_end: string; completed_at: string | null; songs: { title: string } | null }>,
  releasesError: false,
  releases: [{ id: "release-a", title: "First Album", artist_name: "Our Band", release_type: "album", release_status: "released", scheduled_release_date: "2026-11-25T10:00:00Z", manufacturing_complete_at: null, created_at: "2026-11-01T10:00:00Z" }],
}));

const query = (data: unknown, isError = false) => ({ data, isLoading: false, isError, isFetching: false, refetch: vi.fn() });
vi.mock("@/hooks/useFirstSongStarterRewards", () => ({ useFirstSongStarterRewards: () => ({ rewards: query(mock.starter) }) }));
vi.mock("../music/useMobileMusicProgress", () => ({ useMobileMusicProgress: () => ({
  profileId: mock.profileId, isProfileLoading: mock.profileLoading, profileError: null,
  membership: query(mock.bandIds, mock.membershipError), bandIds: mock.bandIds,
  projects: query(mock.projects, mock.projectsError),
  personalRecordings: query(mock.personalRecordings, mock.personalError),
  bandRecordings: query(mock.bandRecordings, mock.bandError),
  releases: query(mock.releases, mock.releasesError), refresh: vi.fn(),
}) }));

describe("mobile music progress companion", () => {
  beforeEach(() => {
    mock.profileId = "character-a"; mock.profileLoading = false; mock.membershipError = false;
    mock.bandIds = ["band-a"]; mock.projectsError = false; mock.personalError = false;
    mock.bandError = false; mock.releasesError = false; mock.starter = { eligible: false };
  });

  it("shows character writing, recorded studio outcomes and band release status without management actions", () => {
    render(<MemoryRouter><MobileMusicProgress /></MemoryRouter>);
    expect(screen.getByText("My New Song")).toBeInTheDocument();
    expect(screen.getByText("Music 50% · Lyrics 25%")).toBeInTheDocument();
    expect(screen.getByText("Written Song")).toBeInTheDocument();
    expect(screen.getByText("Song created")).toBeInTheDocument();
    expect(screen.getByText("My Recorded Track")).toBeInTheDocument();
    expect(screen.getByText("First Album")).toBeInTheDocument();
    expect(screen.getByText("Our Band · album")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /write song|book studio|publish release/i })).not.toBeInTheDocument();
  });

  it("shows the next starter step without offering paid recording or redemption on mobile", () => {
    mock.starter = { eligible: true, writingComplete: true, songId: "song-a", songTitle: "Written Song", drinkAvailable: true };
    render(<MemoryRouter><MobileMusicProgress /></MemoryRouter>);
    expect(screen.getByText("Your first record")).toBeInTheDocument();
    expect(screen.getByText("Use your Backstage Energy Drink in the desktop game.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /use backstage energy drink|book free recording/i })).not.toBeInTheDocument();
  });

  it("does not expose stale music when the active character is missing", () => {
    mock.profileId = null;
    render(<MemoryRouter><MobileMusicProgress /></MemoryRouter>);
    expect(screen.getByText("No active character")).toBeInTheDocument();
    expect(screen.queryByText("My New Song")).not.toBeInTheDocument();
    expect(screen.queryByText("First Album")).not.toBeInTheDocument();
  });

  it("shows explicit failures instead of claiming the catalogue is empty", () => {
    mock.projectsError = true;
    mock.personalError = true;
    mock.releasesError = true;
    render(<MemoryRouter><MobileMusicProgress /></MemoryRouter>);
    expect(screen.getByText("Your writing projects could not be loaded.")).toBeInTheDocument();
    expect(screen.getByText("Some recording data could not be loaded. This list may be incomplete.")).toBeInTheDocument();
    expect(screen.getByText("Band releases could not be loaded.")).toBeInTheDocument();
  });

  it("explains that band releases cannot be shown without active membership", () => {
    mock.bandIds = [];
    render(<MemoryRouter><MobileMusicProgress /></MemoryRouter>);
    expect(screen.getByText("No current band")).toBeInTheDocument();
    expect(screen.queryByText("First Album")).not.toBeInTheDocument();
  });

  it("keeps the database queries scoped to the active character and current bands", () => {
    const source = readFileSync("src/mobile/music/useMobileMusicProgress.ts", "utf8");
    expect(source).toContain('.eq("profile_id", profileId!)');
    expect(source).toContain('.eq("member_status", "active")');
    expect(source).toContain('.in("band_id", bandIds)');
    expect(source).not.toContain('.eq("user_id",');
  });
});
