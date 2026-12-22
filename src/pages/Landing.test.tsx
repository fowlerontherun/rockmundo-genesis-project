import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import Landing from "./Landing";
import About from "./About";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signInWithPassword: signIn } } }));
vi.mock("@/components/VersionHeader", () => ({ releaseLabel: "Test" }));
vi.mock("@/hooks/usePlayerPresenceStats", () => ({ usePlayerPresenceStats: () => ({ loading: true }) }));
vi.mock("@/hooks/useSiteConfig", () => ({ useSiteConfig: () => ({ data: undefined }) }));
vi.mock("@/features/seasonal/HalloweenEventNotice", () => ({ HalloweenPublicBanner: () => null }));

it("links registration and recovery directly and clears credentials on dismissal", async () => {
  signIn.mockRejectedValueOnce(new Error("Network unavailable"));
  render(<MemoryRouter><Landing /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute("href", "/auth?tab=signup");
  const open = () => fireEvent.click(screen.getAllByRole("button", { name: "Log in" })[0]);
  open();
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText("Start a new career")).toHaveAttribute("href", "/auth?tab=signup");
  expect(dialog.getByText("Forgot?")).toHaveAttribute("href", "/auth?tab=forgot");
  fireEvent.change(dialog.getByLabelText("Email"), { target: { value: "test@example.invalid" } });
  fireEvent.change(dialog.getByLabelText("Password"), { target: { value: "temporary" } });
  fireEvent.click(dialog.getByText("Continue"));
  expect(await dialog.findByText(/Check your connection/)).toBeVisible();
  expect(dialog.getByRole("button", { name: "Continue" })).toBeEnabled();
  fireEvent.keyDown(document, { key: "Escape" });
  open();
  expect(screen.getByLabelText("Password")).toHaveValue("");
  expect(screen.queryByText(/Check your connection/)).toBeNull();
});

it("retains legacy About and provides a single community action in V2", () => {
  render(<MemoryRouter><About /></MemoryRouter>);
  if (import.meta.env.VITE_UI_V2_ENABLED === "true") {
    expect(screen.getByRole("link", { name: "Start a new career" })).toHaveAttribute("href", "/auth?tab=signup");
    expect(screen.getByRole("link", { name: "Join Discord" })).toHaveAttribute("rel", "noopener noreferrer");
  } else expect(screen.getByText("Back to Login")).toBeVisible();
});
