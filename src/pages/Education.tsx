import { useSearchParams } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
        <TabsList aria-label="Education sections" className="grid grid-cols-3 w-full h-auto gap-1 p-1">
          <TabsTrigger value="overview" className="flex min-w-0 flex-col items-center justify-center gap-1 whitespace-normal px-1 py-2 text-center text-xs sm:flex-row sm:gap-1.5 sm:py-3 sm:text-sm">
            <LayoutDashboard className="h-4 w-4" /> My learning
          </TabsTrigger>
          <TabsTrigger value="skills" className="flex min-w-0 flex-col items-center justify-center gap-1 whitespace-normal px-1 py-2 text-center text-xs sm:flex-row sm:gap-1.5 sm:py-3 sm:text-sm">
            <ListChecks className="h-4 w-4" /> My skills
          </TabsTrigger>
          <TabsTrigger value="find" className="flex min-w-0 flex-col items-center justify-center gap-1 whitespace-normal px-1 py-2 text-center text-xs sm:flex-row sm:gap-1.5 sm:py-3 sm:text-sm">
            <Search className="h-4 w-4" /> Find learning
          </TabsTrigger>
        </TabsList>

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
