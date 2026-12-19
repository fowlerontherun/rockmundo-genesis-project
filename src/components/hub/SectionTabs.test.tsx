import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { TabsContent } from "@/components/ui/tabs";
import { SectionTab, SectionTabs, SectionTabsList } from "./SectionTabs";

function Address() {
  const location = useLocation();
  return <output data-testid="address">{location.search}</output>;
}

function Menu() {
  return <SectionTabs param="storefront" defaultTab="inventory" tabs={["inventory", "services"]}>
    <SectionTabsList label="Storefront sections">
      <SectionTab tab="inventory" title="Inventory" count={4} />
      <SectionTab tab="services" title="Services" />
      <SectionTab tab="locked" title="Locked" disabled />
    </SectionTabsList>
    <TabsContent value="inventory">Stock list</TabsContent>
    <TabsContent value="services">Service list</TabsContent>
  </SectionTabs>;
}

const open = (entry: string) => render(<MemoryRouter initialEntries={[entry]}><Menu /><Address /></MemoryRouter>);
const select = (name: string) => {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
};

describe("SectionTabs", () => {
  it("opens the section named in the address and shows counts", () => {
    open("/company?tab=storefront&storefront=services");
    expect(screen.getByText("Service list")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Inventory 4" })).toBeInTheDocument();
  });

  it("stores the chosen section under its own parameter and keeps the page's main section", () => {
    open("/company?tab=storefront");
    select("Services");
    expect(screen.getByTestId("address")).toHaveTextContent("?tab=storefront&storefront=services");
    select("Inventory 4");
    expect(screen.getByTestId("address")).toHaveTextContent("?tab=storefront");
    expect(screen.getByTestId("address")).not.toHaveTextContent("storefront=");
  });

  it("falls back to the default section for an unknown value and keeps disabled sections closed", () => {
    open("/company?storefront=nonsense");
    expect(screen.getByText("Stock list")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Locked" })).toBeDisabled();
  });
});
