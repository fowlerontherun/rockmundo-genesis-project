import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ModuleTabs } from "./ModuleTabs";
import { findModuleForPath } from "@/config/fmNavigation";
import { saveShellPage } from "@/lib/shellHistory";

vi.mock("@/config/uiV2", () => ({ uiV2Class: "rm-ui-v2" }));
vi.mock("@/hooks/useTranslation", () => ({ useTranslation: () => ({ language: "en" }) }));

function CurrentLocation() {
  const { pathname, search, hash } = useLocation();
  return <output>{pathname}{search}{hash}</output>;
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

it("restores a filtered page from the keyboard and returns to the hub on a second selection", async () => {
  const user = userEvent.setup();
  const href = "/stage-equipment?tab=inventory#gear";
  saveShellPage("active", findModuleForPath(href), href);
  render(<MemoryRouter initialEntries={["/schedule"]}>
    <ModuleTabs profileId="active" />
    <CurrentLocation />
  </MemoryRouter>);
  expect(screen.queryByRole("button", { name: "City Hall" })).toBeNull();
  expect(screen.getByRole("button", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  const band = screen.getByRole("button", { name: "Band" });
  band.focus();
  await user.keyboard("{Enter}");
  expect(band).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("status").textContent).toBe(href);
  await user.keyboard("{Enter}");
  expect(screen.getByRole("status").textContent).toBe("/band");
});

it("keeps the mayor shortcut outside the nine player modules", async () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={["/world-map"]}>
    <ModuleTabs mayorOffice={{
      cityId: "city", mayorId: "mayor", cityName: "Fixture", country: null,
      approvalRating: 0, termStart: "", termEnd: null,
    }} />
    <CurrentLocation />
  </MemoryRouter>);
  const rail = screen.getByRole("navigation", { name: "Primary modules" });
  expect(within(rail).getAllByRole("button")).toHaveLength(9);
  const office = screen.getByRole("button", { name: "City Hall" });
  await user.click(office);
  expect(office).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("status").textContent).toBe("/cities/city/mayor-dashboard");
});
