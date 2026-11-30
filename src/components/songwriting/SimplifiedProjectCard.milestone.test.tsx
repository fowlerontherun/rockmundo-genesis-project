import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { SongwritingProject } from "@/hooks/useSongwritingData";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  invalidateQueries: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/hooks/useCollaborationInvites", () => ({ useCollaborationInvites: () => ({ collaborators: [] }) }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: "profile-1" }) }));
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const real = await importOriginal<typeof import("@tanstack/react-query")>();
  return { ...real, useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }) };
});
vi.mock("./CollaboratorInviteDialog", () => ({ CollaboratorInviteDialog: () => null }));
vi.mock("./ActiveSongwritingDialog", () => ({ ActiveSongwritingDialog: () => null }));

import { SimplifiedProjectCard } from "./SimplifiedProjectCard";

const project = {
  id: "project-1",
  title: "A New Song",
  genres: ["Rock"],
  status: "completed",
  music_progress: 2000,
  lyrics_progress: 2000,
  polish_attempted: false,
  polish_skipped: false,
  polish_resolved_at: null,
  polish_success_chance: 50,
  songwriting_sessions: [],
} as unknown as SongwritingProject;

function renderProject(onSongCreated: ReturnType<typeof vi.fn>) {
  return render(
    <SimplifiedProjectCard
      project={project}
      isLocked={false}
      onStartSession={vi.fn()}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
      onViewHistory={vi.fn()}
      onSongCreated={onSongCreated}
    />,
  );
}

describe("first-song milestone", () => {
  beforeEach(() => {
    mocks.rpc.mockReset();
    mocks.invalidateQueries.mockClear();
  });

  it("offers finish-now first and celebrates only after the authoritative RPC succeeds", async () => {
    mocks.rpc.mockResolvedValue({ data: { song_id: "song-1", created: true, duplicate: false }, error: null });
    const onSongCreated = vi.fn();
    renderProject(onSongCreated);
    fireEvent.click(screen.getByRole("button", { name: /finish song/i }));
    expect(screen.getByText("Your song is ready to finish")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Finish song now" }));
    await waitFor(() => expect(onSongCreated).toHaveBeenCalledWith({ id: "song-1", title: "A New Song", genre: "Rock" }));
    expect(mocks.rpc).toHaveBeenCalledWith("skip_and_complete_songwriting_project_with_instruments", {
      p_profile_id: "profile-1", p_project_id: "project-1", p_catalog_status: "private", p_band_id: null,
    });
  });

  it("does not celebrate when the server rejects completion", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "SONGWRITING_NOT_COMPLETE" } });
    const onSongCreated = vi.fn();
    renderProject(onSongCreated);
    fireEvent.click(screen.getByRole("button", { name: /finish song/i }));
    fireEvent.click(screen.getByRole("button", { name: "Finish song now" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledTimes(1));
    expect(onSongCreated).not.toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent("The server hasn't confirmed this song is ready yet");
    expect(screen.getByText("Your song is ready to finish")).toBeInTheDocument();
  });

  it("does not re-celebrate an idempotent conversion", async () => {
    mocks.rpc.mockResolvedValue({ data: { song_id: "already-saved", duplicate: true }, error: null });
    const onSongCreated = vi.fn();
    renderProject(onSongCreated);
    fireEvent.click(screen.getByRole("button", { name: /finish song/i }));
    fireEvent.click(screen.getByRole("button", { name: "Finish song now" }));
    await waitFor(() => expect(mocks.invalidateQueries).toHaveBeenCalled());
    expect(onSongCreated).not.toHaveBeenCalled();
  });
});
