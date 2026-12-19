import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useSectionTab } from "../useSectionTab";

function Fixture() {
  const [tab, setTab] = useSectionTab("overview", ["overview", "finances"]);
  const { search } = useLocation();
  return <>
    <output aria-label="Selected section">{tab}</output>
    <output aria-label="URL parameters">{search}</output>
    <button onClick={() => setTab("finances")}>Finances</button>
    <button onClick={() => setTab("overview")}>Overview</button>
    <button onClick={() => (setTab as (value: string) => void)("invalid")}>Invalid</button>
  </>;
}

describe("useSectionTab", () => {
  it("resolves a valid direct link and preserves unrelated query parameters", () => {
    render(<MemoryRouter initialEntries={["/company/example?tab=finances&company=example"]}><Fixture /></MemoryRouter>);
    expect(screen.getByLabelText("Selected section")).toHaveTextContent("finances");
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(screen.getByLabelText("Selected section")).toHaveTextContent("overview");
    expect(screen.getByLabelText("URL parameters")).toHaveTextContent("?company=example");
    fireEvent.click(screen.getByRole("button", { name: "Finances" }));
    expect(screen.getByLabelText("Selected section")).toHaveTextContent("finances");
    expect(screen.getByLabelText("URL parameters")).toHaveTextContent("company=example&tab=finances");
  });

  it("falls back from an invalid deep link and ignores unsupported selections", () => {
    render(<MemoryRouter initialEntries={["/company/example?tab=invalid"]}><Fixture /></MemoryRouter>);
    expect(screen.getByLabelText("Selected section")).toHaveTextContent("overview");
    fireEvent.click(screen.getByRole("button", { name: "Finances" }));
    fireEvent.click(screen.getByRole("button", { name: "Invalid" }));
    expect(screen.getByLabelText("Selected section")).toHaveTextContent("finances");
    expect(screen.getByLabelText("URL parameters")).toHaveTextContent("?tab=finances");
  });
});
