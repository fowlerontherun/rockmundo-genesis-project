import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLanguageStore } from "@/hooks/useTranslation";
import { MobileRadioStrip } from "./MobileRadioStrip";

const mock = vi.hoisted(() => ({
  state: { currentItem: null as null | {
    type: string;
    song?: { title: string; band_name: string };
    content?: { title: string };
  }, isPlaying: false },
  togglePlay: vi.fn(),
  playerMounted: vi.fn(),
}));

vi.mock("@/components/radio/RMRadioPlayer", () => ({
  useRadio: () => ({ state: mock.state, togglePlay: mock.togglePlay }),
  RMRadioPlayer: ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
    mock.playerMounted();
    return open ? <div role="dialog" aria-label="RM Radio"><button onClick={() => onOpenChange(false)}>Close player</button></div> : null;
  },
}));

describe("mobile radio companion strip", () => {
  beforeEach(() => {
    useLanguageStore.getState().setLanguage("en");
    mock.state.currentItem = null;
    mock.state.isPlaying = false;
    mock.togglePlay.mockClear();
    mock.playerMounted.mockClear();
  });

  it("does not load the radio library or autoplay on entering mobile", () => {
    render(<MobileRadioStrip />);
    expect(screen.getByText("Listen to player music")).toBeInTheDocument();
    expect(mock.playerMounted).not.toHaveBeenCalled();
    expect(mock.togglePlay).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Play radio" })).not.toBeInTheDocument();
  });

  it("opens the existing player only on request and closes without pausing audio", async () => {
    const user = userEvent.setup();
    render(<MobileRadioStrip />);
    await user.click(screen.getByRole("button", { name: "Open RM Radio" }));
    expect(screen.getByRole("dialog", { name: "RM Radio" })).toBeInTheDocument();
    expect(mock.playerMounted).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Close player" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mock.togglePlay).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Open RM Radio" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("reflects the current global song and delegates play and pause to the shared radio", async () => {
    const user = userEvent.setup();
    mock.state.currentItem = { type: "song", song: { title: "New Track", band_name: "The Signals" } };
    const { rerender } = render(<MobileRadioStrip />);
    expect(screen.getByText("New Track")).toBeInTheDocument();
    expect(screen.getByText("The Signals")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Play radio" }));
    expect(mock.togglePlay).toHaveBeenCalledTimes(1);
    mock.state.isPlaying = true;
    rerender(<MobileRadioStrip />);
    await user.click(screen.getByRole("button", { name: "Pause radio" }));
    expect(mock.togglePlay).toHaveBeenCalledTimes(2);
    expect(mock.playerMounted).not.toHaveBeenCalled();
  });

  it("labels host segments and station breaks instead of treating them as songs", () => {
    mock.state.currentItem = { type: "host-segment" };
    const { rerender } = render(<MobileRadioStrip />);
    expect(screen.getByText("Blondie")).toBeInTheDocument();
    expect(screen.getByText("Radio presenter")).toBeInTheDocument();
    mock.state.currentItem = { type: "content", content: { title: "RockMundo jingle" } };
    rerender(<MobileRadioStrip />);
    expect(screen.getByText("RockMundo jingle")).toBeInTheDocument();
    expect(screen.getByText("Station break")).toBeInTheDocument();
  });
});
