import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { PreserveQueryRedirect } from "@/components/PreserveQueryRedirect";

function NavigationFixture() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="Current URL">{pathname}{search}{hash}</output>
      <Link to="/music">Music</Link>
      <Link to="/hub/media?tab=radio#now-playing">Legacy Radio link</Link>
      <button onClick={() => navigate(-1)}>Back</button>
      <button onClick={() => navigate(1)}>Forward</button>
      <Routes>
        <Route path="/hub/media" element={<PreserveQueryRedirect to="/media" />} />
        <Route path="*" element={null} />
      </Routes>
    </>
  );
}

const mount = () => {
  const user = userEvent.setup();
  render(<MemoryRouter initialEntries={["/home"]}><NavigationFixture /></MemoryRouter>);
  return {
    click: (name: string) => user.click(screen.getByRole(/^(Back|Forward)$/.test(name) ? "button" : "link", { name })),
    currentUrl: () => screen.getByLabelText("Current URL").textContent,
  };
};

describe("P4 browser navigation history", () => {
  it("supports moving through the app route history in both directions", async () => {
    const { click, currentUrl } = mount();
    await click("Music");
    expect(currentUrl()).toBe("/music");
    await click("Back");
    expect(currentUrl()).toBe("/home");
    await click("Forward");
    expect(currentUrl()).toBe("/music");
  });

  it("preserves query and anchor across a real legacy redirect without creating a Back loop", async () => {
    const { click, currentUrl } = mount();
    await click("Legacy Radio link");
    expect(currentUrl()).toBe("/media?tab=radio#now-playing");
    await click("Back");
    expect(currentUrl()).toBe("/home");
    await click("Forward");
    expect(currentUrl()).toBe("/media?tab=radio#now-playing");
  });
});
