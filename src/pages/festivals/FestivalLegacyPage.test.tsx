import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClientProvider, QueryClient } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import FestivalLegacyPage from "./FestivalLegacyPage";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
const id = "11111111-1111-4111-8111-111111111111";
const record = {
  id,
  category: "largest_profit",
  holderName: "North Shore",
  festivalResultId: id,
  valueText: "123456",
  valueType: "minor_money",
  currencyCode: "GBP",
  unit: "minor",
  achievedYear: 2025,
  evidence: {},
};
function mount(route: string) {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/festivals/" + route]}>
        <Routes>
          <Route path="/festivals/:section" element={<FestivalLegacyPage />} />
          <Route
            path="/festivals/results/:resultId"
            element={<FestivalLegacyPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  rpc.mockReset();
});
it.each([
  ["123456", "GBP", "£1,234.56"],
  ["-105", "GBP", "-£1.05"],
  ["900719925474099312", "GBP", "£9,007,199,254,740,993.12"],
  ["100.0", "GBP", "£1.00"],
  ["100.5", "GBP", "Amount unavailable"],
  ["100", null, "Amount unavailable"],
])(
  "renders %s %s as a monetary record without treating it as an award",
  async (valueText, currencyCode, label) => {
    rpc.mockResolvedValue({ data: [{ ...record, valueText, currencyCode }] });
    mount("records");
    expect(await screen.findByText(label!)).toBeVisible();
    expect(screen.queryByText(/Score/)).toBeNull();
    expect(
      screen.getByRole("link", { name: "View full result" }),
    ).toHaveAttribute("href", "/festivals/results/" + id + "?from=records");
  },
);
it("loads award seasons as awards without showing an invalid record value", async () => {
  rpc.mockResolvedValue({
    data: [
      {
        id,
        seasonYear: 2025,
        category: "act",
        winnerType: "band",
        winnerId: null,
        winnerName: "The North",
        festivalResultId: null,
        score: 90,
        citation: "Opening night",
      },
    ],
  });
  mount("awards?year=2025");
  expect(await screen.findByText(/Score 90.0/)).toBeVisible();
  expect(rpc).toHaveBeenCalledWith("get_festival_awards", { p_year: 2025 });
  expect(screen.queryByText(/NaN/)).toBeNull();
});
it("keeps a way back from an empty page and batches edits until Apply", async () => {
  rpc.mockResolvedValue({ data: { items: [], limit: 24, offset: 24 } });
  mount("history?page=2");
  fireEvent.click(await screen.findByRole("button", { name: "Previous" }));
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  fireEvent.change(screen.getByLabelText("City"), {
    target: { value: "York" },
  });
  fireEvent.change(screen.getByLabelText("Genre"), {
    target: { value: "Jazz" },
  });
  expect(rpc).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  await waitFor(() =>
    expect(rpc).toHaveBeenLastCalledWith(
      "get_festival_history",
      expect.objectContaining({ p_city: "York", p_genre: "Jazz", p_offset: 0 }),
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  await waitFor(() => expect(screen.getByLabelText("City")).toHaveValue(""));
  expect(rpc).toHaveBeenCalledTimes(3);
});
it("keeps unavailable data separate from an empty archive on retry", async () => {
  rpc
    .mockResolvedValueOnce({ error: new Error("offline") })
    .mockResolvedValueOnce({ data: [] });
  mount("records");
  await screen.findByRole("alert");
  fireEvent.click(screen.getByText("Try again"));
  await screen.findByText(/No published results/);
  expect(rpc).toHaveBeenCalledTimes(2);
});
