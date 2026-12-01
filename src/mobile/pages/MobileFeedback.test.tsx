import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MobileFeedback from "./MobileFeedback";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    from: () => ({ insert: mocks.insert }),
  },
}));
vi.mock("@/hooks/use-auth-context", () => ({ useAuth: () => ({ user: { id: "account" } }) }));
vi.mock("@/features/player-feedback-pulse/PlayerFeedbackPulseCard", () => ({ PlayerFeedbackPulseCard: () => null }));

describe("mobile quick feedback", () => {
  beforeEach(() => {
    mocks.insert.mockReset().mockResolvedValue({ error: null });
    mocks.getUser.mockReset().mockResolvedValue({ data: { user: { id: "account" } }, error: null });
  });

  it("submits the selected section into the existing report queue", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><MobileFeedback /></MemoryRouter>);
    const selects = screen.getAllByRole("combobox");
    await user.selectOptions(selects[0], "confusing");
    await user.selectOptions(selects[1], "chat");
    await user.type(screen.getByRole("textbox", { name: "Your feedback" }), "Chat scrolls away while typing.");
    await user.click(screen.getByRole("button", { name: "Send feedback" }));
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledTimes(1));
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: "account",
      category: "ui",
      severity: "low",
      title: "Mobile feedback: Confusing screen",
      description: "Screen: Chat\n\nChat scrolls away while typing.",
    }));
    const payload = mocks.insert.mock.calls[0][0];
    expect(payload.page_url).toMatch(/\/mobile\/chat$/);
    expect(screen.getByRole("status")).toHaveTextContent("Thanks for your feedback!");
  });
});
