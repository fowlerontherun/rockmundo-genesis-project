import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { Calendar, Heart, Users } from "lucide-react";

import { HubLayout, isHubNavigationItemActive, selectHubNavigationItem, type HubNavigationItem } from "./HubLayout";

const characterItems: HubNavigationItem[] = [
  { id: "overview", label: "Overview", path: "/character", icon: Users, matchPaths: ["/character/overview", "/hub/character"] },
  { id: "wellness", label: "Wellness", path: "/wellness", icon: Heart, matchPaths: ["/character/wellness"] },
];

const renderHub = (route: string, items = characterItems) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <HubLayout title="Character" description="Character hub" icon={Users} overviewPath="/character" navigation={items}>
        <p>Hub content</p>
      </HubLayout>
    </MemoryRouter>,
  );

describe("HubLayout", () => {
  it("marks the exact overview route as current", () => {
    renderHub("/character?tab=summary");

    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Wellness" })).not.toHaveAttribute("aria-current");
  });

  it("matches nested and legacy child routes", () => {
    expect(isHubNavigationItemActive("/wellness/recovery", characterItems[1])).toBe(true);
    expect(isHubNavigationItemActive("/character/wellness", characterItems[1])).toBe(true);
    expect(isHubNavigationItemActive("/character", characterItems[1])).toBe(false);
  });

  it("renders logical breadcrumbs from hub metadata", () => {
    renderHub("/wellness");

    expect(screen.getByRole("navigation", { name: "Hub breadcrumb" })).toHaveTextContent("Character");
    expect(screen.getByRole("navigation", { name: "Hub breadcrumb" })).toHaveTextContent("Wellness");
  });

  it("renders mobile-visible horizontal child navigation", () => {
    renderHub("/schedule", [
      { id: "overview", label: "Overview", path: "/schedule", icon: Calendar },
      { id: "education", label: "Education", path: "/booking/education", icon: Calendar },
    ]);

    expect(screen.getByRole("navigation", { name: "Character pages" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Education" })).toBeVisible();
  });
});

describe("hub overflow and route specificity", () => {
  const items: HubNavigationItem[] = [
    { id: "overview", label: "Overview", path: "/music" },
    { id: "songs", label: "Songs", path: "/music/songs" },
    { id: "writing", label: "Writing", path: "/music/songwriting" },
    { id: "practice", label: "Practice", path: "/music/practice" },
    { id: "recording", label: "Recording", path: "/music/recording", mobileVisible: false },
    { id: "releases", label: "Releases", path: "/music/releases", mobileVisible: false },
  ];
  it("promotes a current overflow destination and preserves its link on narrow screens", () => {
    renderHub("/music/recording", items);
    const link = screen.getByRole("link", { name: "Recording" });
    expect(link).toHaveAttribute("aria-current", "page");
    expect(link.className).not.toContain("hidden md:inline-flex");
    const overflow = screen.getByText("More sections", { exact: false }).closest("details");
    expect(overflow?.className).toContain("hidden md:block");
  });
  it("prefers a specific query-qualified route over a generic route", () => {
    const routes: HubNavigationItem[] = [
      { id: "generic", label: "Finance", path: "/finances" },
      { id: "loans", label: "Loans", path: "/finances?tab=loans" },
    ];
    expect(selectHubNavigationItem("/finances?source=home&tab=loans", routes)?.id).toBe("loans");
    expect(selectHubNavigationItem("/finances?tab=personal", routes)?.id).toBe("generic");
  });
});

it("uses the fragment to highlight the current hub link", () => {
  renderHub("/my-companies#festivals", [
    { id: "companies", label: "Companies", path: "/business/companies", matchPaths: ["/my-companies"] },
    { id: "festivals", label: "My Festivals", path: "/my-companies#festivals" },
  ]);
  expect(screen.getByRole("link", { name: "My Festivals" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Companies" })).not.toHaveAttribute("aria-current");
});
