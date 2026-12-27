import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useFestivalSitePlan } from "../application/useFestivalSitePlan";
import { useFestivalTicketPlan, useSaveFestivalTicketPlan } from "../application/useFestivalTicketPlan";
import { FestivalTicketPlanner } from "./FestivalTicketPlanner";

vi.mock("../application/useFestivalSitePlan", () => ({ useFestivalSitePlan: vi.fn() }));
vi.mock("../application/useFestivalTicketPlan", () => ({
  useFestivalTicketPlan: vi.fn(),
  useSaveFestivalTicketPlan: vi.fn(),
}));

describe("festival owner ticket load recovery", () => {
  const refetch = vi.fn();
  beforeEach(() => {
    refetch.mockReset();
    vi.mocked(useFestivalSitePlan).mockReturnValue({
      isLoading: false, isError: false, data: { ready: true },
    } as ReturnType<typeof useFestivalSitePlan>);
    vi.mocked(useFestivalTicketPlan).mockReturnValue({
      isLoading: false, isError: true, data: undefined, refetch,
    } as unknown as ReturnType<typeof useFestivalTicketPlan>);
    vi.mocked(useSaveFestivalTicketPlan).mockReturnValue({
      isPending: false,
    } as ReturnType<typeof useSaveFestivalTicketPlan>);
  });

  it("shows a retry action instead of a misleading empty ticket plan", () => {
    render(<FestivalTicketPlanner festivalCompanyId="company-one" festivalEditionId="edition-one" />);
    expect(screen.getByRole("alert").textContent).toContain("Ticket choices could not be loaded");
    fireEvent.click(screen.getByRole("button", { name: "Retry ticket choices" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("saved ticket demand and concurrent planning", () => {
  const mutate = vi.fn();
  function load(version: number, demand: number | null) {
    vi.mocked(useFestivalTicketPlan).mockReturnValue({
      data: {
        festivalCompanyId: "owner", festivalDates: ["2027-04-01"], usableSiteCapacity: 200,
        planningVersion: version, canWrite: true, ready: false,
        ticketPlan: demand === null ? null : { currencyCode: "GBP", expectedSellThroughBasisPoints: demand },
        products: [], releasePhases: [], capacityAllocations: [],
      },
    } as unknown as ReturnType<typeof useFestivalTicketPlan>);
  }
  beforeEach(() => {
    mutate.mockReset();
    vi.mocked(useFestivalSitePlan).mockReturnValue({ data: { ready: true } } as ReturnType<typeof useFestivalSitePlan>);
    vi.mocked(useSaveFestivalTicketPlan).mockReturnValue({ isPending: false, mutate } as unknown as ReturnType<typeof useSaveFestivalTicketPlan>);
  });

  it("never presents the initial draft assumption as a server forecast", () => {
    load(1, null);
    render(<FestivalTicketPlanner festivalCompanyId="owner" />);
    expect(screen.getByText(/Save your price and availability/)).toBeVisible();
    expect(screen.queryByText(/80%/)).toBeNull();
  });

  it("preserves local edits but blocks overwriting a newer plan until explicitly reloaded", () => {
    load(1, 7250);
    const view = render(<FestivalTicketPlanner festivalCompanyId="owner" />);
    const price = screen.getByLabelText(/Standard ticket price/);
    expect(screen.getByText(/72.5%/)).toBeVisible();
    expect(screen.getByText(/72.5%/).tagName).toBe("OUTPUT");
    expect([...view.container.querySelectorAll("input, select, textarea")]).toEqual([
      price, screen.getByLabelText("Tickets available"),
    ]);
    fireEvent.change(price, { target: { value: "42" } });
    expect(screen.queryByText(/72.5%/)).toBeNull();
    load(2, 0);
    view.rerender(<FestivalTicketPlanner festivalCompanyId="owner" />);
    expect(price).toHaveValue("42");
    const save = screen.getByRole("button", { name: "Save choices" });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Discard edits and reload/ }));
    expect(screen.getByText(/Forecast sell-through: 0%/)).toBeVisible();
    fireEvent.change(price, { target: { value: "25" } });
    fireEvent.click(save);
    expect(mutate.mock.calls[0][0].expectedVersion).toBe(2);
  });
});
