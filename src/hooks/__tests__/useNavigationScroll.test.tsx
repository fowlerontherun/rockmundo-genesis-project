import { useRef, useState } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useNavigationScroll } from "../useNavigationScroll";

function Fixture() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  useNavigationScroll(mainRef);
  return (
    <>
      <div id="outside-shell">Outside the active shell</div>
      <Link to="/world-map?filter=venues">Filter venues</Link>
      <Link to="/mobile#mobile-week-schedule">My Schedule</Link>
      <Link to="/world-map#outside-shell">Unknown anchor</Link>
      <Link to="/world-map">World Map</Link>
      <button onClick={() => setScheduleLoaded(true)}>Finish loading</button>
      <main ref={mainRef}>
        {pathname === "/world-map" && <div id="London venues">London</div>}
        {scheduleLoaded && <div id="mobile-week-schedule">Upcoming week</div>}
      </main>
    </>
  );
}

function mount(path: string) {
  const scrollMain = vi.spyOn(HTMLElement.prototype, "scrollTo").mockClear();
  const scrollTarget = vi.spyOn(Element.prototype, "scrollIntoView").mockClear();
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={[path]}><Fixture /></MemoryRouter>);
  return { scrollMain, scrollTarget, user };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("navigation scrolling", () => {
  it("scrolls to an encoded desktop anchor inside the active main panel", () => {
    const { scrollMain, scrollTarget } = mount("/world-map#London%20venues");
    expect(scrollTarget).toHaveBeenCalledOnce();
    expect(scrollTarget.mock.contexts[0]).toBe(screen.getByText("London"));
    expect(scrollMain).not.toHaveBeenCalled();
  });

  it("finds the companion schedule when its route content arrives after navigation", async () => {
    const { scrollMain, scrollTarget, user } = mount("/world-map");
    scrollMain.mockClear();
    await user.click(screen.getByRole("link", { name: "My Schedule" }));
    expect(scrollMain).toHaveBeenCalledOnce();
    expect(scrollTarget).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Finish loading" }));
    await waitFor(() => expect(scrollTarget).toHaveBeenCalledOnce());
    expect(scrollTarget.mock.contexts[0]).toBe(screen.getByText("Upcoming week"));

    await user.click(screen.getByRole("link", { name: "My Schedule" }));
    expect(scrollTarget).toHaveBeenCalledTimes(2);
  });

  it("never uses an anchor outside the shell and cancels pending searches on navigation", async () => {
    const { scrollTarget, user } = mount("/world-map");
    await user.click(screen.getByRole("link", { name: "Unknown anchor" }));
    await user.click(screen.getByRole("link", { name: "My Schedule" }));
    await user.click(screen.getByRole("link", { name: "World Map" }));
    await user.click(screen.getByRole("button", { name: "Finish loading" }));
    expect(scrollTarget).not.toHaveBeenCalled();
  });

  it("leaves same-page filters alone and safely resets malformed anchors", async () => {
    const { scrollMain, scrollTarget, user } = mount("/world-map");
    scrollMain.mockClear();
    await user.click(screen.getByRole("link", { name: "Filter venues" }));
    expect(scrollMain).not.toHaveBeenCalled();
    expect(scrollTarget).not.toHaveBeenCalled();
    cleanup();
    const malformed = mount("/world-map#%E0%A4%");
    expect(malformed.scrollMain).toHaveBeenCalledOnce();
    expect(malformed.scrollTarget).not.toHaveBeenCalled();
  });
});
