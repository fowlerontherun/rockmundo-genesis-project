import { uiV2Class } from "@/config/uiV2";
import { learningProgressLabel, learningProgressPercent } from "@/features/education/utils/developmentPresentation";
import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Search, ArrowRight, CheckCircle2 } from "lucide-react";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { getSkillDisplayProgress } from "@/utils/skillProgressDisplay";
import { useEducationSkillDefinitions } from "../hooks/useEducationSkillDefinitions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { isEducationSkillVisible, useSkillTierAccess } from "../hooks/useSkillTierAccess";
import { formatEducationSkillName } from "../utils/educationUi";

export const EducationMySkillsTab = () => {
  const educationBase = useLocation().pathname.startsWith("/mobile") ? "/mobile/education" : "/education";
  const { profileId } = useActiveProfile();
  const { skillProgress, loading: progressLoading, error: progressError, refetch: retryProgress } = useGameData();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "mine" | "available">("mine");
  const [limit, setLimit] = useState(40);
  const [sort, setSort] = useState<"level" | "progress">("level");

  const catalogue = useEducationSkillDefinitions();
  const definitions = catalogue.data ?? [];
  const tierAccess = useSkillTierAccess(profileId, definitions.filter((definition) => definition.is_active && !definition.is_hidden).map((definition) => definition.slug));
  const accessBySkill = tierAccess.data ?? new Map<string, boolean>();

  const rows = useMemo(() => {
    const progressBySlug = new Map((skillProgress ?? []).map((skill) => [skill.skill_slug, skill]));
    return definitions
      .filter((definition) => definition.is_active && !definition.is_hidden && isEducationSkillVisible(definition.slug, accessBySkill))
      .map((definition) => {
        const progressRecord = progressBySlug.get(definition.slug);
        const raw = getSkillDisplayProgress((progressRecord ?? { current_level: 0, current_xp: 0, required_xp: 100 }) as any);
        const maxed = raw.current_level >= definition.max_level;
        const progress = maxed ? { ...raw, is_max_level: true, next_level: null, progress_percent: 100 } : raw;
        return {
          slug: definition.slug,
          name: definition.name || formatEducationSkillName(definition.slug),
          tier: definition.tier,
          maxLevel: definition.max_level,
          progress,
        };
      })
      .sort((a, b) => Number(b.progress.is_unlocked) - Number(a.progress.is_unlocked)
        || b.progress.current_level - a.progress.current_level || a.name.localeCompare(b.name));
  }, [definitions, skillProgress, accessBySkill]);

  const filtered = useMemo(() => rows.filter((row) => {
    if (filter === "mine" && !row.progress.is_unlocked) return false;
    if (filter === "available" && row.progress.is_unlocked) return false;
    if (search.trim() && !(row.name + " " + row.slug).toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  }).sort((a, b) => sort === "progress" ? Number(b.progress.is_unlocked && !b.progress.is_max_level && b.progress.xp_required_for_next_level !== null) - Number(a.progress.is_unlocked && !a.progress.is_max_level && a.progress.xp_required_for_next_level !== null) || b.progress.progress_percent - a.progress.progress_percent : 0), [rows, filter, search, sort]);

  if (catalogue.isLoading || progressLoading || tierAccess.isLoading) return <p className="py-12 text-center text-muted-foreground">Loading your skills...</p>;
  if (catalogue.isError || tierAccess.isError || progressError) {
    return <Alert variant="destructive" role="alert"><AlertDescription>
      Skill availability could not be verified. Locked skills remain hidden.
      <Button size="sm" variant="outline" onClick={() => { void catalogue.refetch(); void tierAccess.refetch(); void retryProgress(); }} className="ml-2">Retry</Button>
    </AlertDescription></Alert>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">My Skills</h2>
        <p className="text-sm text-muted-foreground">See what you know and choose what to learn next. Professional and Mastery skills appear when their prerequisites are complete.</p>
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="min-h-11 pl-9" value={search} placeholder="Search available skills..." onChange={(event) => { setSearch(event.target.value); setLimit(40); }} aria-label="Search available skills" />
      </div>
      <div className="flex flex-wrap gap-2">
        {([
          ["all", "All available"],
          ["mine", "Skills I know"],
          ["available", "New to learn"],
        ] as const).map(([value, label]) => (
          <Button key={value} size="sm" className="min-h-10" variant={filter === value ? "default" : "outline"} aria-pressed={filter === value} onClick={() => { setFilter(value); setLimit(40); }}>{label}</Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">Sort by</span><Button size="sm" variant={sort === "level" ? "secondary" : "outline"} aria-pressed={sort === "level"} onClick={() => { setSort("level"); setLimit(40); }}>Level</Button><Button size="sm" variant={sort === "progress" ? "secondary" : "outline"} aria-pressed={sort === "progress"} onClick={() => { setSort("progress"); setLimit(40); }}>Next level progress</Button></div>
      <p role="status" className="text-xs text-muted-foreground">{filtered.length} visible skills · {rows.filter((skill) => skill.progress.is_unlocked).length} learned</p>
      {filtered.length === 0 && (
        <Card className="border-dashed"><CardContent className="py-6 text-sm text-muted-foreground">
          <p>No skills match this view. Try a different search or select New to learn.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => { setSearch(""); setFilter("all"); setLimit(40); }}>Clear search and show available skills</Button>
        </CardContent></Card>
      )}
      {uiV2Class ? <div className="min-w-0 overflow-x-auto rounded-lg border bg-card" role="region" aria-label="Learning skill table" tabIndex={0}><table className="w-full min-w-[440px] text-left text-sm"><caption className="sr-only">Visible skills and eligible learning options</caption><thead className="bg-muted/30 text-xs text-muted-foreground"><tr>{["Skill","Level","XP progress","Learning"].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody className="divide-y">{filtered.slice(0,limit).map(skill => { const percent = learningProgressPercent(skill.progress, skill.maxLevel); return <tr key={skill.slug} className="align-top"><th scope="row" className="p-2 font-normal"><p className="font-semibold [overflow-wrap:anywhere]">{skill.name}</p><p className="text-xs capitalize text-muted-foreground">{skill.tier} tier</p></th><td className="p-2 tabular-nums">{skill.progress.is_unlocked ? skill.progress.current_level : "Not learned"}</td><td className="min-w-[115px] space-y-1 p-2 text-xs">{learningProgressLabel(skill.progress, skill.maxLevel)}{percent !== null && <Progress value={percent} aria-label={skill.name+" level progress"} />}</td><td className="p-2"><Button asChild size="sm" variant="outline"><Link to={educationBase+"?tab=find&skill="+encodeURIComponent(skill.slug)}>{skill.progress.is_unlocked ? "Improve" : "Learn"}</Link></Button></td></tr>;})}</tbody></table></div> : <div className="grid gap-3 md:grid-cols-2">
        {filtered.slice(0, limit).map((skill) => (
          <Card key={skill.slug}><CardContent className="p-4 space-y-3">
            <div className="flex flex-wrap items-start gap-3 justify-between">
              <div className="min-w-0">
                <p className="font-semibold [overflow-wrap:anywhere]">{skill.name}</p>
                <p className="text-xs text-muted-foreground">{skill.tier === "basic" ? "Foundation" : skill.tier === "professional" ? "Professional" : "Mastery"} tier</p>
              </div>
              <Badge variant={skill.progress.is_unlocked ? "secondary" : "outline"}>
                {skill.progress.is_unlocked ? "Level " + skill.progress.current_level : "Ready to learn"}
              </Badge>
            </div>
            {skill.progress.is_unlocked && (
              <div className="space-y-1">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                  <span>{skill.progress.is_max_level ? "Maximum level" : "Progress towards level " + skill.progress.next_level}</span>
                  <span>{skill.progress.is_max_level ? <CheckCircle2 className="h-4 w-4" /> : Math.round(skill.progress.progress_percent) + "%"}</span>
                </div>
                {!skill.progress.is_max_level && skill.progress.xp_required_for_next_level !== null && <p className="text-xs text-muted-foreground">{skill.progress.xp_into_level.toLocaleString()} / {skill.progress.xp_required_for_next_level.toLocaleString()} XP</p>}
                <Progress value={skill.progress.is_max_level ? 100 : skill.progress.progress_percent} aria-label={skill.name + " level progress"} />
              </div>
            )}
            <Button asChild variant="outline" size="sm" className="w-full min-h-11">
              <Link to={educationBase + "?tab=find&skill=" + encodeURIComponent(skill.slug)}>
                {skill.progress.is_unlocked ? "Improve skill" : "Learn this skill"} <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </CardContent></Card>
        ))}
      </div>}
      {filtered.length > limit && <Button variant="outline" className="w-full" onClick={() => setLimit((current) => current + 40)}>Show more skills</Button>}
    </div>
  );
};
