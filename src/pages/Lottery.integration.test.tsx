import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import Lottery from "./Lottery";

const state = vi.hoisted(() => ({
  profileId: "active",
  retry: vi.fn(),
  drawFailed: false,
  numbers: [7, 2, 3, 4, 5, 6, 1],
}));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => ({ profileId: state.profileId }) }));
vi.mock("@/hooks/useGameData", () => ({ useGameData: () => ({ profile: { id: "active", cash: 10 } }) }));
vi.mock("@/components/fm/FMPageScaffold", () => ({
  FMPageScaffold: ({ children, headerActions }: React.PropsWithChildren<{headerActions: React.ReactNode}>) =>
    <main>{headerActions}{children}</main>,
}));
vi.mock("@/hooks/useLottery", () => ({
  TICKET_COST: 2,
  MAX_TICKETS_PER_DRAW: 10,
  useCurrentDraw: () => ({ data: state.drawFailed ? null : { id: "d", status: "pending", jackpot_amount: 0 }, isError: state.drawFailed, refetch: state.retry }),
  useMyTicketsForDraw: () => ({ data: [] }),
  useMyTickets: () => ({ data: [{
    id: "winner", profile_id: "active", lottery_draws: { status: "drawn" },
    selected_numbers: state.numbers, prize_cash: 2, prize_xp: 10, prize_fame: 1,
  }] }),
  useDrawHistory: () => ({ data: [] }),
  useBuyTicket: () => ({}),
  useClaimPrize: () => ({}),
}));

it("displays actual awards and zero jackpot, hides stale data and offers retry", () => {
  const view = render(<MemoryRouter><Lottery /></MemoryRouter>);
  expect(screen.getByText("Won $2 + 10 XP + 1 Fame")).toBeVisible();
  expect(screen.getByText("Jackpot $0")).toBeVisible();
  expect(state.numbers[0]).toBe(7);
  state.profileId = "other";
  view.rerender(<MemoryRouter><Lottery /></MemoryRouter>);
  expect(screen.queryByText(/Won/)).toBeNull();
  expect(screen.queryByText(/Buy Ticket/)).toBeNull();
  expect(screen.getByText("Cash —")).toBeVisible();
  state.drawFailed = true;
  view.rerender(<MemoryRouter><Lottery /></MemoryRouter>);
  expect(screen.getByText("Jackpot —")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(state.retry).toHaveBeenCalledOnce();
});
