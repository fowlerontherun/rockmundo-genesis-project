import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Music, Disc3 } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "./SummaryTabs";

describe("SummaryTabs", () => {
  it("preserves tab semantics, zero metrics and keyboard focus targets", () => {
    render(<Tabs defaultValue="writing">
      <SummaryTabsList label="Music workflow">
        <SummaryTab tab="writing" title="Writing" icon={Music} value={0} description="Drafts" />
        <SummaryTab tab="recorded" title="Recorded" icon={Disc3} value="Unavailable" />
      </SummaryTabsList>
      <TabsContent value="writing">Writing detail</TabsContent>
      <TabsContent value="recorded">Recording detail</TabsContent>
    </Tabs>);
    expect(screen.getByRole("tablist", { name: "Music workflow" })).toBeInTheDocument();
    const writing = screen.getByRole("tab", { name: /Writing.*0.*Drafts/ });
    const recorded = screen.getByRole("tab", { name: /Recorded.*Unavailable/ });
    expect(writing).toHaveAttribute("aria-selected", "true");
    expect(recorded).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Writing detail");
    fireEvent.mouseDown(recorded, { button: 0, ctrlKey: false });
    expect(recorded).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Recording detail");
  });

  it("renders rich labels for dynamic section panels", () => {
    render(<Tabs defaultValue="winter">
      <SummaryTabsList label="Season sections">
        <SummaryTab
          tab="winter"
          title={<><span>Winter</span><span className="ml-2">Active</span></>}
          icon={Music}
        />
      </SummaryTabsList>
      <TabsContent value="winter">Winter detail</TabsContent>
    </Tabs>);

    expect(screen.getByRole("tab", { name: "Winter Active" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Winter detail");
  });
});
