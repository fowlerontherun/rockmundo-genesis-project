import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MobileSongEditor } from "./MobileSongEditor";
const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("@/hooks/useSongwritingData", () => ({ useSongwritingData: () => ({ updateProject: { mutateAsync: save, isPending: false } }) }));
vi.mock("@/components/songwriting/ProjectCollaboratorsPanel", () => ({ ProjectCollaboratorsPanel: ({ isOwner }: { isOwner: boolean }) => <p>{isOwner ? "Invitations available" : "Invitations locked"}</p> }));
const project = { id: "p1", title: "Neon Tide", lyrics: "Old verse", status: "writing", updated_at: "", music_progress: 0, lyrics_progress: 0, sessions_completed: 0, estimated_sessions: 3, is_locked: false, song_id: null };
const show = (locked = false) => render(<QueryClientProvider client={new QueryClient()}><MobileSongEditor project={{ ...project, is_locked: locked }} profileId="character1" userId="account1" /></QueryClientProvider>);
beforeEach(() => { save.mockReset(); });
afterEach(cleanup);
it("saves canonical and initial lyrics together, including clearing lyrics", async () => {
  save.mockResolvedValue("p1"); show();
  fireEvent.change(screen.getByLabelText("Lyrics for Neon Tide"), { target: { value: "New verse\nNew chorus" } });
  fireEvent.click(screen.getByRole("button", { name: "Save lyrics" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith({ id: "p1", lyrics: "New verse\nNew chorus", initial_lyrics: "New verse\nNew chorus" }));
  await screen.findByText("Lyrics saved.");
  fireEvent.change(screen.getByLabelText("Lyrics for Neon Tide"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Save lyrics" }));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith({ id: "p1", lyrics: "", initial_lyrics: "" }));
});
it("retains unsaved edits after a failed save", async () => {
  save.mockImplementation(async () => { throw new Error("Connection lost"); }); show();
  fireEvent.change(screen.getByLabelText("Lyrics for Neon Tide"), { target: { value: "Keep these lyrics" } });
  fireEvent.click(screen.getByRole("button", { name: "Save lyrics" }));
  await screen.findByText("Lyrics could not be saved. Your edits are still here; try again.");
  expect(screen.getByLabelText("Lyrics for Neon Tide")).toHaveValue("Keep these lyrics");
});
it("does not edit lyrics or invite writers during a locked session", () => {
  show(true);
  expect(screen.getByLabelText("Lyrics for Neon Tide")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save lyrics" })).toBeDisabled();
  expect(screen.getByText("Invitations locked")).toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});
