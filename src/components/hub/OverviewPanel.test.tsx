import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { Music } from "lucide-react";
import { OverviewPanel } from "./OverviewPanel";

afterEach(cleanup);

describe("OverviewPanel", () => {
  it("provides a real navigation link and preserves zero metrics", () => {
    render(<MemoryRouter><OverviewPanel title="Songs" value={0} description="Recent songs" icon={Music} to="/music/songs" /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Songs.*0.*Recent songs/i }).getAttribute("href")).toBe("/music/songs");
    expect(screen.getByText("0")).toBeTruthy();
  });
  it("invokes detail actions through a native non-submit button", () => {
    const open = vi.fn();
    render(<OverviewPanel title="Details" icon={Music} onClick={open} />);
    const button = screen.getByRole("button", { name: "Details" });
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
