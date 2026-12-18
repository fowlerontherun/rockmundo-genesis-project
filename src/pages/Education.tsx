import { useSearchParams } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { CharacterDevelopmentNav } from "@/components/character/CharacterDevelopmentNav";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { GraduationCap, LayoutDashboard, ListChecks, Search } from "lucide-react";
import { EducationOverviewTab } from "@/features/education/components/EducationOverviewTab";
import { EducationMySkillsTab } from "@/features/education/components/EducationMySkillsTab";
import { EducationExploreTab } from "@/features/education/components/EducationExploreTab";

type EducationMainTab = "overview" | "skills" | "find";

/** Preserve old deep links so existing schedules, hubs and bookmarks still work. */
const resolveTab = (requested: string | null): EducationMainTab => {
  if (requested === "skills") return "skills";
  if (["find", "books", "university", "videos", "mentors", "players"].includes(requested ?? "")) return "find";
  return "overview";
};

const Education = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const activeTab = resolveTab(requestedTab);
  const luthieryFocus = searchParams.get("skill") === "luthiery";

  const switchTab = (value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", value);
    if (value === "find" && !next.get("method") && ["books", "university", "videos", "mentors", "players"].includes(requestedTab ?? "")) {
      next.set("method", requestedTab!);
    }
    setSearchParams(next, { replace: true });
  };

  return (
    <FMPageScaffold
      title="Education"
      subtitle="See what you know, track your progress and discover what to learn next."
      icon={GraduationCap}
      backTo="/hub/character"
      backLabel="Back to Character Hub"
    >
      <CharacterDevelopmentNav current="education" />
      {luthieryFocus && (
        <Alert className="mt-6 border-primary/30 bg-primary/5">
          <AlertTitle>Learning Luthiery</AlertTitle>
          <AlertDescription>Start with Luthiery Basics. Professional and Mastery study become visible when the preceding tier reaches its configured maximum level.</AlertDescription>
        </Alert>
      )}

      <Tabs value={activeTab} onValueChange={switchTab} className="space-y-4">
        <SummaryTabsList label="Education sections" className="lg:grid-cols-3">
          <SummaryTab tab="overview" title="My learning" icon={LayoutDashboard} description="Current study, attendance and progress" />
          <SummaryTab tab="skills" title="My skills" icon={ListChecks} description="Known skills and new learning options" />
          <SummaryTab tab="find" title="Find learning" icon={Search} description="Books, courses, videos and mentors" />
        </SummaryTabsList>

        <TabsContent value="overview" className="min-w-0 space-y-4 sm:space-y-6">
          <EducationOverviewTab />
        </TabsContent>
        <TabsContent value="skills" className="min-w-0 space-y-4 sm:space-y-6">
          <EducationMySkillsTab />
        </TabsContent>
        <TabsContent value="find" className="min-w-0 space-y-4 sm:space-y-6">
          <EducationExploreTab />
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default Education;
