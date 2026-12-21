import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { bandSections } from "./bandSections";

export function BandSectionTabs() {
  return (
    <TabsList aria-label="Band sections" className="flex h-auto flex-wrap justify-start">
      {bandSections.map(section => (
        <TabsTrigger className="min-h-11 capitalize sm:min-h-9" key={section} value={section}>
          {section}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
