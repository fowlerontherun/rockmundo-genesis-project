import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FestivalCommerceAnalytics } from "../components/FestivalCommerceAnalytics";

const { pricing, vendor } = vi.hoisted(() => ({ pricing: vi.fn(), vendor: vi.fn() }));
vi.mock("../commerceB6", () => ({
  useFestivalCommerceAnalytics: () => ({ data: {
    linked: true, festivalLaunchId: "launch", reconciliation: { balanced: true, codes: [] },
    tickets: { currencyCode: "GBP", products: [
      { id: "general", name: "General", basePriceMinor: 1000, rules: [] },
      { id: "premium", name: "Premium", basePriceMinor: 2000, rules: [] },
    ] },
  } }),
  useSaveFestivalTicketPricingRule: () => ({ mutate: pricing }),
  useSaveFestivalVendorAssignment: () => ({ mutate: vendor }),
}));

const edit = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

it("keeps cleared prices empty and validates exact pricing before saving", () => {
  render(<FestivalCommerceAnalytics editionId="summer" />);
  const save = screen.getByRole("button", { name: "Save pricing rule" });
  edit("Minimum price (GBP)", "");
  expect(screen.getByLabelText("Minimum price (GBP)")).toHaveValue("");
  expect(save).toBeDisabled();
  edit("Ticket tier", "premium");
  expect(screen.getByLabelText("Minimum price (GBP)")).toHaveValue("20.00");
  for (const [field, invalid, valid] of [
    ["Minimum price (GBP)", "30.01", "21.17"], ["Sell-through from %", "100.01", "42.01"],
    ["Priority", "1.1", "0"], ["Price adjustment %", "-90.01", "-12.34"],
  ]) {
    edit(field, invalid);
    expect(save).toBeDisabled();
    fireEvent.click(save);
    edit(field, valid);
    expect(save).toBeEnabled();
  }
  expect(pricing).not.toHaveBeenCalled();
  fireEvent.click(save);
  expect(pricing).toHaveBeenCalledWith(expect.objectContaining({
    ticketProductId: "premium", minPriceMinor: 2117, maxPriceMinor: 3000,
    minSellThroughBasisPoints: 4201, adjustmentBasisPoints: -1234, priority: 0,
  }));
});

it("rejects malformed shares, accepts explicit zero and isolates edition drafts", () => {
  const view = render(<FestivalCommerceAnalytics editionId="summer" />);
  edit("Stall name", "North");
  edit("Vendor name", "Coffee");
  edit("Recipient ID", "3f7b70f6-7b1e-43e9-b890-a2d65164285a");
  const save = screen.getByRole("button", { name: "Save vendor assignment" });
  for (const text of ["", "100.01", "2.045", "invalid"]) {
    edit("Revenue share %", text);
    expect(save).toBeDisabled();
  }
  edit("Revenue share %", "0");
  fireEvent.click(save);
  expect(vendor).toHaveBeenCalledWith(expect.objectContaining({ revenueShareBasisPoints: 0 }));
  view.rerender(<FestivalCommerceAnalytics editionId="winter" />);
  expect(screen.getByLabelText("Recipient ID")).toHaveValue("");
  expect(screen.getByLabelText("Revenue share %")).toHaveValue("20");
});
