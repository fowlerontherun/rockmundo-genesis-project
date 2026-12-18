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

  it("uses a compact layout for navigation-only panels and retains metric space for zero", () => {
    render(<MemoryRouter>
      <OverviewPanel title="Library" description="Open your songs" icon={Music} to="/music/songs" />
      <OverviewPanel title="Releases" value={0} icon={Music} to="/music/releases" />
    </MemoryRouter>);
    expect(screen.getByRole("link", { name: /Library/ }).className).toContain("min-h-16");
    expect(screen.getByRole("link", { name: /Releases/ }).className).toContain("min-h-24");
    expect(screen.getByText("0")).toBeTruthy();
  });
});
