import { Link } from "react-router-dom";
import { Guitar, Mic2, Wallet } from "lucide-react";
import PanelCard from "@/components/fm/PanelCard";
import { bandHubNavigation } from "@/config/hubNavigation";
import { BAND_LIVE_LINKS } from "./BandLiveWorkflowNav";

const sections = [
  { title: "Music", icon: Mic2, items: ["repertoire", "setlists", "rehearsals"] },
  { title: "Production", icon: Guitar, items: ["equipment", "crew", "gigs"] },
  { title: "Management", icon: Wallet, items: ["finances", "history", "settings"] },
];
export function BandWorkspace() {
  return (
    <nav aria-label="Band management overview" className="grid gap-2 sm:grid-cols-3">
      {sections.map(({ title, icon: Icon, items }) => (
        <PanelCard
          key={title}
          title={
            <span className="flex items-center gap-2">
              <Icon className="text-primary" size={15} />
              {title}
            </span>
          }
          bodyClassName="divide-y px-3 py-0"
        >
          {items.map((id) => {
            const link =
              bandHubNavigation.find((i) => i.id === id) ?? BAND_LIVE_LINKS.find((i) => i.id === id);
            if (!link) return null;
            return (
              <Link
                key={id}
                to={link.path}
                className="flex items-center justify-between gap-2 py-2 text-xs hover:text-primary"
              >
                {link.label}
                {(id === "equipment" || id === "crew") && (
                  <span className="text-muted-foreground">Primary band</span>
                )}
                <span aria-hidden="true" className="text-primary">
                  →
                </span>
              </Link>
            );
          })}
        </PanelCard>
      ))}
    </nav>
  );
}
