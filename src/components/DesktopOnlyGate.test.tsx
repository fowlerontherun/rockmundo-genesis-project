import { uiV2Class } from "@/config/uiV2";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopOnlyGate } from "./DesktopOnlyGate";

const route = () => <main>Desktop shell</main>;
function Companion() {
  const { pathname, search, hash } = useLocation();
  return <main>Companion destination: {pathname}{search}{hash}</main>;
}

const viewport = (width: number) => act(() => {
  vi.stubGlobal("innerWidth", width);
  window.dispatchEvent(new Event("resize"));
});

const mount = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/mobile/*" element={<Companion />} />
      <Route path="*" element={<DesktopOnlyGate>{route()}</DesktopOnlyGate>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  vi.stubEnv("DEV", false);
  localStorage.removeItem("rm-desktop-gate-bypass");
});

afterEach(() => {
  localStorage.removeItem("rm-desktop-gate-bypass");
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("desktop width gate", () => {
  it.each([
    [768, "/schedule", "/mobile"],
    [1024, "/inbox", "/mobile/inbox"],
    [1200, "/world/festivals/rockhall", "/mobile/festivals/rockhall"],
    [1439, "/booking/work", "/mobile?view=book"],
    [1200, "/schedule?day=2#mobile-week-schedule", "/mobile?day=2#mobile-week-schedule"],
    [1200, "/song-manager", "/mobile/songs"],
  ])("offers the relevant companion at %dpx without changing the desktop gate", async (width, path, destination) => {
    const user = userEvent.setup();
    viewport(width);
    mount(path);
    expect(screen.getByRole("heading", { name: uiV2Class ? "Choose your game view" : "Desktop Only" })).toBeVisible();
    expect(screen.queryByText("Desktop shell")).not.toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Open mobile companion" });
    expect(link).toHaveAttribute("href", destination);
    await user.click(link);
    expect(screen.getByText(`Companion destination: ${destination}`)).toBeVisible();
    expect(localStorage.getItem("rm-desktop-gate-bypass")).toBeNull();
  });

  it.each(["/merchandise?item=11#stock", "/song-manager?song=17#edit", "/travel?booking=2", "/music/charts?region=uk"])(
    "offers Today explicitly when %s has no equivalent",
    async (path) => {
      viewport(1024);
      mount(path);
      const link = screen.getByRole("link", { name: "Open Today in mobile companion" });
      expect(link).toHaveAttribute("href", "/mobile");
      await userEvent.click(link);
      expect(screen.getByText("Companion destination: /mobile")).toBeVisible();
    },
  );

  it("keeps the desktop shell available when the window reaches its existing minimum", () => {
    viewport(1439);
    mount("/home");
    expect(screen.getByRole("link", { name: "Open mobile companion" })).toBeVisible();
    viewport(1440);
    expect(screen.getByText("Desktop shell")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Open mobile companion" })).not.toBeInTheDocument();
  });

  it("retains the existing explicit desktop preview override", async () => {
    const user = userEvent.setup();
    viewport(1024);
    mount("/inbox");
    await user.click(screen.getByRole("button", { name: uiV2Class ? "Open full game" : "Preview anyway (dev)" }));
    expect(screen.getByText("Desktop shell")).toBeVisible();
    expect(localStorage.getItem("rm-desktop-gate-bypass")).toBe("1");
  });
});
