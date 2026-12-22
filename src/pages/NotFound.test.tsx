import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import NotFound from "./NotFound";

const session = vi.hoisted(() => ({ signedIn: false }));
vi.mock("@/hooks/use-auth-context", () => ({
  useAuth: () => ({ user: session.signedIn ? { id: "player" } : null }),
}));

it.each([false, true])("provides a recovery link without echoing path data (signed in %s)", signedIn => {
  session.signedIn = signedIn;
  const enabled = import.meta.env.VITE_UI_V2_ENABLED === "true";
  const { container } = render(
    <MemoryRouter initialEntries={["/missing/private-id?token=secret"]}>
      <NotFound />
    </MemoryRouter>,
  );
  expect(screen.getByRole("link")).toHaveAttribute("href", enabled && signedIn ? "/home" : "/");
  expect(container.innerHTML).not.toMatch(/private-id|secret/);
  expect(container.querySelectorAll('[data-scene="city"]')).toHaveLength(enabled ? 1 : 0);
});
