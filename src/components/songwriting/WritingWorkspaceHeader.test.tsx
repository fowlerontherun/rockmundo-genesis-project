import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WritingWorkspaceHeader } from "./WritingWorkspaceHeader";

describe("WritingWorkspaceHeader", () => {
  it("shows genuine counts, including zero, and an actionable desk", () => {
    const open = vi.fn();
    render(<WritingWorkspaceHeader writingCount={2} readyCount={0} catalogueCount={7} focusTitle="A new song" onOpenDesk={open} />);
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("0")).toBeTruthy();
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getByText("On your desk: A new song")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open writing desk" }));
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("does not treat unavailable data as an empty catalogue", () => {
    render(<WritingWorkspaceHeader writingCount={null} readyCount={null} catalogueCount={null} onOpenDesk={() => {}} />);
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(screen.queryByText("0")).toBeNull();
  });
});
