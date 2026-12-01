// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as christmas from "./christmas";
import { FestiveToggle } from "./FestiveToggle";
import { ChristmasDecorations } from "./ChristmasDecorations";

vi.mock("./christmas", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./christmas")>();
  return { ...actual, isChristmasSeason: vi.fn(() => true) };
});

const overlay = () => screen.queryByTestId("festive-overlay");

beforeEach(() => {
  localStorage.clear();
  vi.mocked(christmas.isChristmasSeason).mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("FestiveToggle", () => {
  it("switches the snowfall off and remembers the choice", () => {
    render(
      <>
        <FestiveToggle />
        <ChristmasDecorations />
      </>,
    );
    expect(overlay()).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Turn festive decorations off" }));

    expect(localStorage.getItem(christmas.CHRISTMAS_OPT_OUT_KEY)).toBe("1");
    expect(overlay()).toBeNull();
    expect(screen.getByRole("button", { name: "Turn festive decorations on" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("turns the snowfall back on from the same control", () => {
    localStorage.setItem(christmas.CHRISTMAS_OPT_OUT_KEY, "1");
    render(
      <>
        <FestiveToggle />
        <ChristmasDecorations />
      </>,
    );
    expect(overlay()).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Turn festive decorations on" }));

    expect(localStorage.getItem(christmas.CHRISTMAS_OPT_OUT_KEY)).toBeNull();
    expect(overlay()).not.toBeNull();
  });

  it("stays hidden outside the Christmas window", () => {
    vi.mocked(christmas.isChristmasSeason).mockReturnValue(false);
    render(<FestiveToggle />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
