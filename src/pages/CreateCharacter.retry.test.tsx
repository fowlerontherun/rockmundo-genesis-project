import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import CreateCharacter from "./CreateCharacter";

const mutate = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useCharacterSlots", () => ({
  useCharacterSlots: () => ({ createCharacter: { mutate, isError: true, error: new Error("Offline") } }),
}));
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

it("retains the new-character onboarding and error callbacks on retry", () => {
  render(<MemoryRouter><CreateCharacter /></MemoryRouter>);
  expect(screen.getByRole("alert")).toHaveTextContent("Offline");
  expect(mutate).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(mutate).toHaveBeenCalledTimes(2);
  for (const [, callbacks] of mutate.mock.calls) {
    expect(callbacks.onSuccess).toBeTypeOf("function");
    expect(callbacks.onError).toBeTypeOf("function");
  }
});
