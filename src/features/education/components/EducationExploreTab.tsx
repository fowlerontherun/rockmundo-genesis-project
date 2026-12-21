import { uiV2Class } from "@/config/uiV2";
import { ArtworkFrame } from "@/components/game-art/GameArtwork";
import type { SceneId } from "@/components/game-art/registry";
import { useSearchParams, useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { BookOpen, GraduationCap, PlaySquare, Users, UserRoundSearch, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BooksTab } from "./BooksTab";
import { UniversityTab } from "./UniversityTab";
import { VideosTab } from "./VideosTab";
import { MentorsTab } from "./MentorsTab";
import { PlayerLearningNetwork } from "./PlayerLearningNetwork";
import { formatEducationSkillName } from "../utils/educationUi";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useSkillTierAccess } from "../hooks/useSkillTierAccess";
import { useLearningMethodCounts } from "../hooks/useLearningMethodCounts";
import { chooseEducationMethod, hasNoListedEducationResources, type EducationMethod } from "../utils/educationMethodChoice";

const methodScenes: Record<EducationMethod, SceneId> = {books:"library", university:"campus", videos:"lesson", mentors:"training", players:"classroom"};
const methods = [
  { value: "books", label: "Books", icon: BookOpen },
  { value: "university", label: "University", icon: GraduationCap },
  { value: "videos", label: "Videos", icon: PlaySquare },
  { value: "mentors", label: "Mentors", icon: Users },
  { value: "players", label: "Players", icon: UserRoundSearch },
] as const;


export const EducationExploreTab = () => {
  const educationBase = useLocation().pathname.startsWith("/mobile") ? "/mobile/education" : "/education";
  const [params, setParams] = useSearchParams();
  const requested = params.get("method") ?? params.get("tab");

  const skill = params.get("skill");
  const { profileId } = useActiveProfile();
  const access = useSkillTierAccess(profileId, skill ? [skill] : []);
  const skillVisible = Boolean(skill && access.data?.get(skill) === true);
  const counts = useLearningMethodCounts(skill, skillVisible);
  const method = chooseEducationMethod(requested, skillVisible, counts.data);

  // A manually constructed URL must never reveal higher-tier discovery details.
  useEffect(() => {
    if (!skill || !access.isSuccess || skillVisible) return;
    const next = new URLSearchParams(params);
    next.delete("skill");
    setParams(next, { replace: true });
  }, [skill, skillVisible, access.isSuccess, params, setParams]);

  const selectMethod = (nextMethod: EducationMethod) => {
    const next = new URLSearchParams(params);
    next.set("tab", "find");
    next.set("method", nextMethod);
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Find Learning</h2>
        <p className="text-sm text-muted-foreground">Choose a skill, then compare the ways you can learn it. Only unlocked tiers are shown.</p>
      </div>
      {skill && skillVisible ? (
        <div className="rounded-lg border bg-primary/5 p-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">Focused skill: <strong>{formatEducationSkillName(skill)}</strong></span>
          <Button asChild size="sm" variant="outline"><Link to={`${educationBase}?tab=skills`}>Change skill</Link></Button>
        </div>
      ) : (
        <Card className="border-dashed"><CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-medium">{skill ? access.isError ? "Skill access unavailable" : "Checking skill access..." : "Not sure what to learn?"}</p>
            <p className="text-muted-foreground">{skill ? "Only previously unlocked skills can be selected here." : "Start with a skill and the available learning options will follow."}</p>
          </div>
          <Button asChild size="sm" variant="outline"><Link to={`${educationBase}?tab=skills`}><Search className="mr-2 h-4 w-4" /> Choose skill</Link></Button>
        </CardContent></Card>
      )}
      {access.isError && <div role="alert" className="text-sm text-muted-foreground">Skill access could not be verified. <Button variant="outline" size="sm" onClick={() => void access.refetch()}>Retry</Button></div>}
      {skillVisible && (
        <p className="text-xs text-muted-foreground" role="status">
          {(counts.isError || (counts.data && Object.values(counts.data).some(count => count === null))) ? "Some resource counts are unavailable. You can still browse learning methods." : counts.isLoading ? "Checking learning resources..." : "Resource counts show catalogue entries, not guaranteed class places or mentor bookings."}
        </p>
      )}
      {skillVisible && !counts.isLoading && hasNoListedEducationResources(counts.data) && (
        <p className="text-sm text-muted-foreground" role="status">No listed books, courses, videos or mentors for this skill yet. You can explore player learning or choose another skill.</p>
      )}
      <nav className="grid grid-cols-2 gap-2 pb-2 lg:grid-cols-5" aria-label="Learning methods">
        {methods.map((item) => {
          const Icon = item.icon;
          return (
            <Button key={item.value} type="button" size="sm"
              variant={method === item.value ? "default" : "outline"}
              onClick={() => selectMethod(item.value)}
              aria-current={method === item.value ? "page" : undefined}
              className="min-h-11 h-auto min-w-0 justify-start gap-2 whitespace-normal px-2 py-2 text-left"
            >
              {uiV2Class ? <ArtworkFrame scene={methodScenes[item.value]} format="tile" sizes="48px" className="w-12 shrink-0" /> : <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}<span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item.label}</span>
              {skillVisible && counts.data && item.value !== "players" && counts.data[item.value] !== null && (
                <span className="shrink-0 text-xs tabular-nums opacity-80">({counts.data[item.value]})</span>
              )}
            </Button>
          );
        })}
      </nav>
      {skillVisible && counts.isLoading && <p role="status" className="py-4 text-sm text-muted-foreground">Finding available learning methods...</p>}
      {(!skill || (skillVisible && !counts.isLoading)) && (
        <>
          {method === "books" && <BooksTab key={skill ?? "all"} />}
          {method === "university" && <UniversityTab key={skill ?? "all"} />}
          {method === "videos" && <VideosTab key={skill ?? "all"} />}
          {method === "mentors" && <MentorsTab key={skill ?? "all"} />}
          {method === "players" && <PlayerLearningNetwork />}
        </>
      )}
    </div>
  );
};
