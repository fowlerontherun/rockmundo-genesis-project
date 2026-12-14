import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MobileBook from "./MobileBook";
import { nextWholeHour, readLastPractice, rememberPractice, tomorrowMorning } from "./mobilePracticePreferences";

const mock = vi.hoisted(() => ({
  profileId: "character-a",
  loading: false,
  online: true,
  skills: [
    { skill_slug: "guitar", current_level: 10 },
    { skill_slug: "bass", current_level: 2 },
    { skill_slug: "locked_skill", current_level: 0 },
  ],
  canPractice: true,
  restrictionsError: false,
  restrictionsFetching: false,
  mutate: vi.fn(),
  recovery: vi.fn(),
}));

vi.mock("../hooks/useMobileOnline", () => ({ useMobileOnline: () => mock.online, isMobileOnline: () => mock.online }));
vi.mock("@/hooks/useGameData", () => ({
  useGameData: () => ({ profile: { id: mock.profileId }, skillProgress: mock.skills, loading: mock.loading }),
}));
vi.mock("@/hooks/useSkillPractice", () => ({
  usePracticeSkill: () => ({ mutate: mock.mutate, isPending: false }),
  useSkillPracticeRestrictions: () => ({
    data: { canPractice: mock.canPractice, sessionsRemaining: 3 },
    isError: mock.restrictionsError,
    isFetching: mock.restrictionsFetching,
    isLoading: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/useActivityBooking", () => ({ createScheduledActivity: mock.recovery }));

function openBook(profileId = "character-a", recoveryOnly = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter>
    <MobileBook profileId={profileId} recoveryOnly={recoveryOnly} onBack={vi.fn()} />
  </MemoryRouter></QueryClientProvider>);
}

describe("mobile practice shortcuts", () => {
  beforeEach(() => {
    localStorage.clear();
    mock.profileId = "character-a";
    mock.loading = false;
    mock.online = true;
    mock.canPractice = true;
    mock.restrictionsError = false;
    mock.restrictionsFetching = false;
    mock.mutate.mockReset();
    mock.recovery.mockReset();
  });

  it("remembers the last successful skill separately for each character", async () => {
    const user = userEvent.setup();
    rememberPractice("character-a", "bass");
    rememberPractice("character-b", "drums");
    openBook();
    expect(screen.getByRole("combobox", { name: "Skill" })).toHaveValue("bass");
    await user.selectOptions(screen.getByRole("combobox", { name: "Skill" }), "guitar");
    expect(readLastPractice("character-a")).toBe("bass");
    await user.click(screen.getByRole("button", { name: "Use last practice: Bass" }));
    expect(screen.getByRole("combobox", { name: "Skill" })).toHaveValue("bass");
    await user.selectOptions(screen.getByRole("combobox", { name: "Skill" }), "guitar");
    await user.click(screen.getByRole("button", { name: "Tomorrow, 9 am" }));
    expect(mock.mutate).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Book practice" }));
    expect(mock.mutate).toHaveBeenCalledWith(expect.objectContaining({
      skillSlug: "guitar", expectedProfileId: "character-a", scheduledStart: expect.any(Date),
    }), expect.any(Object));
    expect(readLastPractice("character-a")).toBe("bass");
    await act(async () => { await mock.mutate.mock.calls[0][1].onSuccess(); });
    await waitFor(() => expect(readLastPractice("character-a")).toBe("guitar"));
    expect(readLastPractice("character-b")).toBe("drums");
  });

  it("does not restore a skill that is no longer unlocked", () => {
    rememberPractice("character-a", "locked_skill");
    openBook();
    expect(screen.getByRole("combobox", { name: "Skill" })).toHaveValue("guitar");
    expect(screen.queryByRole("button", { name: /Use last practice/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Locked Skill/ })).not.toBeInTheDocument();
  });

  it("does not expose the previous character's skills or allow booking during a switch", () => {
    mock.profileId = "character-b";
    openBook();
    expect(screen.queryByRole("combobox", { name: "Skill" })).not.toBeInTheDocument();
    expect(screen.getByText("Loading active character…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Book recovery time" })).toBeDisabled();
    expect(mock.mutate).not.toHaveBeenCalled();
  });

  it("requires successful availability checks before allowing practice", () => {
    mock.restrictionsFetching = true;
    openBook();
    expect(screen.getByRole("button", { name: "Book practice" })).toBeDisabled();
  });

  it("opens a focused recovery form without booking automatically", async () => {
    const user = userEvent.setup();
    mock.recovery.mockResolvedValue(undefined);
    openBook("character-a", true);
    expect(screen.getByRole("heading", { name: "Plan recovery" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Skill" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tomorrow, 9 am" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Duration" }), "2");
    expect(mock.recovery).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Book recovery time" }));
    await waitFor(() => expect(mock.recovery).toHaveBeenCalledTimes(1));
    const booking = mock.recovery.mock.calls[0][0];
    expect(booking).toMatchObject({ expectedProfileId: "character-a", activityType: "health" });
    expect(booking.scheduledEnd.getTime() - booking.scheduledStart.getTime()).toBe(2 * 60 * 60 * 1000);
  });

  it("keeps recovery confirmation disabled during a character change", () => {
    mock.profileId = "character-b";
    openBook("character-a", true);
    expect(screen.getByRole("button", { name: "Book recovery time" })).toBeDisabled();
    expect(mock.recovery).not.toHaveBeenCalled();
  });

  it("does not submit practice or recovery while offline", async () => {
    mock.online = false;
    const user = userEvent.setup();
    openBook();
    expect(screen.getByText(/No booking is queued/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Book practice" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Book recovery time" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Book practice" }));
    await user.click(screen.getByRole("button", { name: "Book recovery time" }));
    expect(mock.mutate).not.toHaveBeenCalled();
    expect(mock.recovery).not.toHaveBeenCalled();
  });

  it("requires a schedule review after an unconfirmed recovery booking", async () => {
    mock.recovery.mockRejectedValue(new Error("Connection interrupted"));
    const user = userEvent.setup();
    openBook("character-a", true);
    await user.click(screen.getByRole("button", { name: "Book recovery time" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The booking was not confirmed");
    expect(screen.getByRole("button", { name: "Review schedule" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Book recovery time" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Book recovery time" }));
    expect(mock.recovery).toHaveBeenCalledTimes(1);
  });

  it("uses local calendar time for quick choices, including midnight rollover", () => {
    const now = new Date(2026, 11, 1, 23, 45);
    expect(nextWholeHour(now)).toEqual(new Date(2026, 11, 2, 0, 0));
    expect(tomorrowMorning(now)).toEqual(new Date(2026, 11, 2, 9, 0));
    expect(readLastPractice(null)).toBe("");
  });
});
