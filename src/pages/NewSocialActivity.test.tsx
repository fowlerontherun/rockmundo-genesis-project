import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import NewSocialActivity from "./NewSocialActivity";

const state = vi.hoisted(() => ({ profileId: "host", create: vi.fn(), search: vi.fn() }));
vi.mock("@/services/publicProfileSearch", () => ({ searchPublicProfiles: state.search }));
vi.mock("@/features/social-activities/service", () => ({ createSocialActivity: state.create }));
vi.mock("@/hooks/useActiveProfile", () => ({ useActiveProfile: () => state }));
afterEach(() => { cleanup(); state.profileId = "host"; state.create.mockReset(); state.search.mockReset(); });

function page(url = "/") {
  const client = new QueryClient();
  const tree = () => <MemoryRouter initialEntries={[url]}><QueryClientProvider client={client}><NewSocialActivity /></QueryClientProvider></MemoryRouter>;
  const rendered = render(tree());
  return () => rendered.rerender(tree());
}

function send() {
  fireEvent.change(screen.getByLabelText("Date and time"), { target: { value: "2035-06-05T10:30" } });
  fireEvent.click(screen.getByText("Send invitations"));
}

it("supports manual input and sends each musician once", async () => {
  state.create.mockResolvedValue({ id: "plan" });
  page();
  fireEvent.change(screen.getByLabelText("Participant profile IDs"), { target: { value: "guest, Guest" } });
  send();
  await waitFor(() => expect(state.create).toHaveBeenCalledWith(expect.objectContaining({ participantIds: ["guest"] })));
});

it("rejects over-capacity coffee and clears the draft on switch", () => {
  const refresh = page();
  fireEvent.change(screen.getByLabelText("Participant profile IDs"), { target: { value: "guest, other" } });
  send();
  expect(state.create).not.toHaveBeenCalled();
  state.profileId = "other";
  refresh();
  expect(screen.getByLabelText<HTMLInputElement>("Participant profile IDs").value).toBe("");
});

it("only searches on explicit V2 submission and excludes the host", async () => {
  state.search.mockResolvedValue([{ id: "host", username: "host" }, { id: "guest", username: "guest" }]);
  state.create.mockResolvedValue({ id: "plan" });
  page();
  if (import.meta.env.VITE_UI_V2_ENABLED !== "true") {
    expect(screen.queryByText("Search")).toBeNull();
    expect(screen.getByLabelText("Participant profile IDs")).toBeTruthy();
    return;
  }
  fireEvent.change(screen.getByPlaceholderText("Name or username"), { target: { value: "gu" } });
  expect(state.search).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Search"));
  const add = await screen.findByRole("button", { name: "Add @guest" });
  expect(state.search).toHaveBeenCalledWith("gu", "host", 8);
  expect(screen.queryByLabelText("Add @host")).toBeNull();
  fireEvent.click(add);
  send();
  await waitFor(() => expect(state.create).toHaveBeenCalledWith(expect.objectContaining({ participantIds: ["guest"] })));
});

it("preselects an enabled activity from Plan this", () => {
  page("/social/activities/new?type=meal");
  expect(screen.getByRole("combobox", { name: "Activity" }).textContent).toContain("Meal");
});
