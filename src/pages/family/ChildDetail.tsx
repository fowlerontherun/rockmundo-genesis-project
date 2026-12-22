import { useActiveProfile } from "@/hooks/useActiveProfile";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { uiV2Class } from "@/config/uiV2";
import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScoreGauge } from "@/components/social/ScoreGauge";
import {
  Baby,
  ArrowLeft,
  UtensilsCrossed,
  Moon,
  Gamepad2,
  GraduationCap,
  TreePine,
  Heart,
  Sparkles,
  Clock,
  BookOpen,
  Briefcase,
  PencilLine,
  MessagesSquare,
  Coins,
  Palette,
  AlertTriangle,
  Lock,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  usePlayerChild,
  useChildInteractions,
  useApplyChildInteraction,
  type ChildInteractionType,
  type ChildInteraction,
} from "@/hooks/useChildInteractions";
import {
  useChildAgeProgression,
  SCHOOL_STAGES,
  type SchoolStage,
} from "@/hooks/useChildAgeProgression";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useResolvedChildTraits,
  useChildSynergiesForTraits,
} from "@/hooks/useChildTraits";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useChildSchoolEvents,
  useGenerateSchoolMilestones,
} from "@/hooks/useChildSchoolEvents";
import { ParentTeacherDayDialog } from "@/components/family/ParentTeacherDayDialog";
import { ComingOfAgeDialog } from "@/components/family/ComingOfAgeDialog";
import { Star } from "lucide-react";

/** Format a single trait modifier value for display. */
function formatModifier(key: string, value: number): string {
  if (key.endsWith("_mult")) {
    const stat = key.replace(/_mult$/, "");
    const pct = Math.round((value - 1) * 100);
    if (pct === 0) return "";
    return `${pct > 0 ? "+" : ""}${pct}% ${stat}`;
  }
  if (key.endsWith("_add")) {
    const stat = key.replace(/_add$/, "");
    return `${value > 0 ? "+" : ""}${value} ${stat}`;
  }
  return `${value} ${key}`;
}

interface ActionDef {
  type: ChildInteractionType;
  label: string;
  icon: typeof Baby;
  description: string;
  color: string;
  /** Stages where this action is available. */
  stages: SchoolStage[];
  /** Optional UI grouping. */
  group?: "care" | "education" | "social";
  /** Hint shown for locked actions. */
  unlockHint?: string;
}

const ACTIONS: ActionDef[] = [
  {
    type: "feed",
    label: "Feed",
    icon: UtensilsCrossed,
    description: "+25 food, +5 mood",
    color: "text-amber-500",
    group: "care",
    stages: ["infant", "toddler", "preschool", "primary", "middle", "high"],
  },
  {
    type: "sleep",
    label: "Nap",
    icon: Moon,
    description: "+30 sleep, +3 mood",
    color: "text-indigo-400",
    group: "care",
    stages: ["infant", "toddler", "preschool", "primary"],
  },
  {
    type: "comfort",
    label: "Comfort",
    icon: Heart,
    description: "+8 mood, +5 stability",
    color: "text-social-love",
    group: "care",
    stages: ["infant", "toddler", "preschool", "primary", "middle", "high"],
  },
  {
    type: "play",
    label: "Play",
    icon: Gamepad2,
    description: "+20 affection, +5 bond",
    color: "text-social-loyalty",
    group: "social",
    stages: ["toddler", "preschool", "primary", "middle"],
  },
  {
    type: "outing",
    label: "Outing",
    icon: TreePine,
    description: "+15 mood, +8 bond",
    color: "text-emerald-500",
    group: "social",
    stages: ["preschool", "primary", "middle", "high"],
  },
  {
    type: "teach_skill",
    label: "Teach",
    icon: GraduationCap,
    description: "+15 learning, +2 stability",
    color: "text-social-chemistry",
    group: "education",
    stages: ["preschool", "primary", "middle", "high"],
  },
  {
    type: "discipline",
    label: "Discipline",
    icon: AlertTriangle,
    description: "+6 stability, −8 mood, −4 bond",
    color: "text-amber-600",
    group: "social",
    stages: ["preschool", "primary", "middle", "high"],
    unlockHint: "Unlocks at age 4",
  },
  {
    type: "hobby",
    label: "Hobby Session",
    icon: Palette,
    description: "+12 affection, +12 learning, +8 mood",
    color: "text-fuchsia-500",
    group: "education",
    stages: ["primary", "middle", "high"],
    unlockHint: "Unlocks in Primary School",
  },
  {
    type: "homework",
    label: "Help with Homework",
    icon: PencilLine,
    description: "+25 learning, +2 stability, +4 bond, −3 mood",
    color: "text-sky-500",
    group: "education",
    stages: ["primary", "middle", "high"],
    unlockHint: "Unlocks in Primary School",
  },
  {
    type: "talk",
    label: "Have a Talk",
    icon: MessagesSquare,
    description: "+10 stability, +6 mood, +10 bond",
    color: "text-social-trust",
    group: "social",
    stages: ["middle", "high"],
    unlockHint: "Unlocks in Middle School",
  },
  {
    type: "allowance",
    label: "Give Allowance",
    icon: Coins,
    description: "+12 mood, +6 bond",
    color: "text-yellow-500",
    group: "social",
    stages: ["middle", "high"],
    unlockHint: "Unlocks in Middle School",
  },
];

const STAGE_ICON: Record<SchoolStage, typeof Baby> = {
  infant: Baby,
  toddler: Baby,
  preschool: BookOpen,
  primary: BookOpen,
  middle: GraduationCap,
  high: GraduationCap,
  graduated: Briefcase,
};

const NEED_KEYS = ["food", "sleep", "affection", "learning"] as const;

export default function ChildDetail() {
  const { childId } = useParams<{ childId: string }>();
  const navigate = useNavigate();
  const profile = useActiveProfile();
  const query = usePlayerChild(childId, profile.profileId);
  if (profile.isLoading || query.isLoading) {
    return <div role="status" aria-label="Loading family details" className="mx-auto max-w-3xl space-y-4 p-4">
      <Skeleton className="h-10 w-40" />
      <Skeleton className="h-48 w-full" />
    </div>;
  }
  const child = query.data;
  const profileId = profile.profileId;
  if (!childId || !profileId || profile.error || query.isError || !child || child.id !== childId ||
      (child.parent_a_id !== profileId && child.parent_b_id !== profileId)) {
    const action = <div className="flex flex-wrap justify-center gap-2">
      <Button variant="outline" onClick={() => navigate("/social/relationships?tab=legacy")}>Family</Button>
      {query.isError && profileId && <Button onClick={() => query.refetch()}>Retry</Button>}
    </div>;
    return <div role="alert" className={`${uiV2Class ?? ""} mx-auto max-w-3xl space-y-3 p-4`}>
      {uiV2Class ? <EmptyState icon={Baby} title="Family details unavailable" action={action} /> :
        <><p>Family details unavailable</p>{action}</>}
    </div>;
  }
  return <ChildWorkspace key={profileId + childId} child={child} profileId={profileId} childId={childId} />;
}

function ChildWorkspace({ child, profileId, childId }: {
  child: NonNullable<ReturnType<typeof usePlayerChild>["data"]>;
  profileId: string;
  childId: string;
}) {
  const navigate = useNavigate();
  const interactionsQuery = useChildInteractions(childId, profileId);
  const interactions = interactionsQuery.data ?? [];
  const schoolQuery = useChildSchoolEvents(childId, profileId);
  const schoolEvents = schoolQuery.data ?? [];
  const apply = useApplyChildInteraction(childId);
  const progression = useChildAgeProgression(child);
  const generateMilestones = useGenerateSchoolMilestones();
  const liveAgeForGen = progression?.liveAge ?? child?.current_age ?? 0;
  useEffect(() => {
    if (childId && liveAgeForGen >= 0) {
      generateMilestones.mutate(childId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId, liveAgeForGen]);

  const liveAge = progression?.liveAge ?? child.current_age ?? 0;
  const stageMeta = progression?.stageMeta ?? SCHOOL_STAGES[0];
  const StageIcon = STAGE_ICON[stageMeta.stage];

  const needs = (child.needs as Record<string, number>) ?? {
    food: 70,
    sleep: 70,
    affection: 70,
    learning: 50,
  };
  const mood = child.mood ?? 70;
  const potentials = child.inherited_potentials;
  const inherited = Object.fromEntries(
    Object.entries(potentials && typeof potentials === "object" && !Array.isArray(potentials) ? potentials : {})
      .filter((item): item is [string, number] => typeof item[1] === "number" && Number.isFinite(item[1])),
  );
  const topPotentials = Object.entries(inherited)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 4);
  const traitKeys: string[] = Array.isArray(child.traits)
    ? (child.traits as string[])
    : [];
  const traits = useResolvedChildTraits(traitKeys);
  const synergies = useChildSynergiesForTraits(traitKeys);

  const isAdult = stageMeta.stage === "graduated";
  const visibleActions = ACTIONS.filter((a) =>
    a.stages.includes(stageMeta.stage),
  );
  // Locked actions: not available now, but unlock at a later stage the child will reach.
  const stageOrder: SchoolStage[] = [
    "infant",
    "toddler",
    "preschool",
    "primary",
    "middle",
    "high",
    "graduated",
  ];
  const currentStageIdx = stageOrder.indexOf(stageMeta.stage);
  const lockedUpcoming = ACTIONS.filter(
    (a) =>
      !a.stages.includes(stageMeta.stage) &&
      a.stages.some((s) => stageOrder.indexOf(s) > currentStageIdx),
  );
  const groupedVisible = {
    care: visibleActions.filter((a) => a.group === "care"),
    education: visibleActions.filter((a) => a.group === "education"),
    social: visibleActions.filter((a) => a.group === "social"),
  };

  // Stage progress bar: percent through current stage's age range.
  const [minAge, maxAge] = stageMeta.ageRange;
  const stageSpan = Math.max(1, Math.min(maxAge, 18) - minAge + 1);
  const stagePct = Math.min(
    100,
    Math.round(((liveAge - minAge + 1) / stageSpan) * 100),
  );

  return (
    <div className={uiV2Class ? "rm-ui-v2 mx-auto min-w-0 max-w-3xl space-y-3 p-3 text-fm-fg [overflow-wrap:anywhere]" : "container max-w-3xl mx-auto p-4 space-y-4"}>
      {uiV2Class ? <PageHeader title={`${child.name} ${child.surname}`} icon={Baby} backTo="/family/timeline" backLabel="Family timeline" /> :
        <Button variant="ghost" size="sm" onClick={() => navigate("/family/timeline")} className="-ml-2">
          <ArrowLeft className="h-4 w-4 mr-1" /> Family timeline
        </Button>}
      {interactionsQuery.isError && <p role="alert">Care history unavailable. <Button variant="outline" onClick={() => interactionsQuery.refetch()}>Retry</Button></p>}

      {/* Header */}
      <Card className="border-social-loyalty/30 bg-gradient-to-br from-social-loyalty/5 to-transparent">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              {!uiV2Class && <div className="rounded-full bg-social-loyalty/15 p-3">
                <Baby className="h-6 w-6 text-social-loyalty" />
              </div>}
              <div>
                {!uiV2Class && <h1 className="text-xl font-bold">
                  {child.name} {child.surname}
                </h1>}
                <div className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
                  Age {liveAge}
                  <Badge variant="outline" className="text-[10px] gap-1">
                    <StageIcon className="h-3 w-3" /> {stageMeta.label}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    {child.playability_state}
                  </Badge>
                </div>
                {child.last_interaction_at && (
                  <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Last interaction{" "}
                    {formatDistanceToNow(new Date(child.last_interaction_at), {
                      addSuffix: true,
                    })}
                  </p>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-muted-foreground">Mood</p>
              <p className="text-2xl font-bold text-social-loyalty">{mood}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Life stage */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <StageIcon className="h-4 w-4 text-social-chemistry" /> Life Stage ·{" "}
            {stageMeta.label}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {stageMeta.description}
          </p>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-social-chemistry transition-all"
              style={{ width: `${stagePct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>Age {minAge}</span>
            <span>{stagePct}% through stage</span>
            <span>{maxAge >= 999 ? "Adult" : `Age ${maxAge}`}</span>
          </div>
        </CardContent>
      </Card>

      {/* Needs (hide for adults) */}
      {!isAdult && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Heart className="h-4 w-4 text-social-love" /> Needs
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {NEED_KEYS.map((key) => (
              <ScoreGauge
                key={key}
                label={key.charAt(0).toUpperCase() + key.slice(1)}
                value={Number(needs[key] ?? 0)}
                max={100}
                color={
                  Number(needs[key] ?? 0) < 30 ? "destructive" : "social-trust"
                }
                variant="bar"
                size="sm"
              />
            ))}
          </CardContent>
        </Card>
      )}

      {/* Bonds & stability */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-social-chemistry" /> Wellbeing
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-3">
          <ScoreGauge
            label="Stability"
            value={child.emotional_stability ?? 70}
            max={100}
            color="social-trust"
            variant="bar"
            size="sm"
          />
          <ScoreGauge
            label="Bond A"
            value={child.bond_parent_a ?? 50}
            max={100}
            color="social-love"
            variant="bar"
            size="sm"
          />
          <ScoreGauge
            label="Bond B"
            value={child.bond_parent_b ?? 50}
            max={100}
            color="social-loyalty"
            variant="bar"
            size="sm"
          />
        </CardContent>
      </Card>

      {/* Personality traits — born with these, modulate every interaction */}
      {traits.length > 0 && (
        <Card className="border-social-chemistry/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-social-chemistry" /> Personality
              <span className="text-[10px] font-normal text-muted-foreground">
                Affects how interactions land
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <TooltipProvider delayDuration={150}>
              <div className="flex flex-wrap gap-1.5">
                {traits.map((t) => (
                  <Tooltip key={t.key}>
                    <TooltipTrigger asChild>
                      <Badge
                        variant="outline"
                        className="text-[11px] gap-1 border-social-chemistry/40 bg-social-chemistry/5 cursor-help"
                      >
                        <Sparkles className="h-3 w-3 text-social-chemistry" />
                        {t.name}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-[260px]">
                      <p className="text-xs font-semibold">{t.name}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t.description}
                      </p>
                      {Object.keys(t.modifiers ?? {}).length > 0 && (
                        <div className="mt-1.5 space-y-0.5">
                          {Object.entries(t.modifiers).map(
                            ([interaction, mods]) => (
                              <p key={interaction} className="text-[10px]">
                                <span className="capitalize text-foreground/80">
                                  {interaction.replace(/_/g, "")}:
                                </span>
                                {""}
                                <span className="text-muted-foreground">
                                  {Object.entries(mods)
                                    .map(([k, v]) => formatModifier(k, v))
                                    .join(",")}
                                </span>
                              </p>
                            ),
                          )}
                        </div>
                      )}
                    </TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </TooltipProvider>
          </CardContent>
        </Card>
      )}

      {/* Trait Synergies — bonus effects unlocked by trait pairs */}
      {synergies.length > 0 && (
        <Card className="border-amber-400/30 bg-gradient-to-br from-amber-400/5 to-transparent">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-400" /> Trait Synergies
              <span className="text-[10px] font-normal text-muted-foreground">
                Occasional bonus effects when both traits are present
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <TooltipProvider delayDuration={150}>
              <div className="space-y-1.5">
                {synergies.map((s) => {
                  const bonusEntries = Object.entries(
                    s.bonus_effects ?? {},
                  ).filter(([, v]) => Number(v) !== 0);
                  return (
                    <Tooltip key={s.key}>
                      <TooltipTrigger asChild>
                        <div className="rounded-md border border-amber-400/30 bg-amber-400/5 p-2 cursor-help">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                              <span className="text-xs font-semibold">
                                {s.label}
                              </span>
                              <Badge
                                variant="outline"
                                className="text-[9px] h-4 px-1 capitalize"
                              >
                                {s.trait_a} + {s.trait_b}
                              </Badge>
                              {s.interaction_type && (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] h-4 px-1 capitalize"
                                >
                                  on {s.interaction_type.replace(/_/g, "")}
                                </Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-amber-500 font-semibold">
                              {Math.round(s.trigger_chance * 100)}% chance
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {s.description}
                          </p>
                          {bonusEntries.length > 0 && (
                            <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5">
                              Bonus:{" "}
                              {bonusEntries
                                .map(
                                  ([k, v]) =>
                                    `${Number(v) > 0 ? "+" : ""}${v} ${k}`,
                                )
                                .join(",")}
                            </p>
                          )}
                        </div>
                      </TooltipTrigger>
                      {s.flavor && (
                        <TooltipContent side="top" className="max-w-[280px]">
                          <p className="text-xs italic">"{s.flavor}"</p>
                        </TooltipContent>
                      )}
                    </Tooltip>
                  );
                })}
              </div>
            </TooltipProvider>
          </CardContent>
        </Card>
      )}

      {/* Interaction Actions — gated by stage */}
      {!isAdult ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Care &amp; Activities</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(["care", "education", "social"] as const).map((group) => {
              const items = groupedVisible[group];
              if (items.length === 0) return null;
              const groupLabel =
                group === "care"
                  ? "Daily Care"
                  : group === "education"
                    ? "Education"
                    : "Social & Bonding";
              return (
                <div key={group} className="space-y-1.5">
                  <p className="text-[10px] text-muted-foreground font-semibold">
                    {groupLabel}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {items.map(
                      ({ type, label, icon: Icon, description, color }) => (
                        <Button
                          key={type}
                          variant="outline"
                          className="h-auto flex-col items-start gap-1 p-3 text-left"
                          disabled={apply.isPending}
                          onClick={() => apply.mutate({ type })}
                        >
                          <div className="flex items-center gap-2 w-full">
                            <Icon className={`h-4 w-4 ${color}`} />
                            <span className="text-sm font-semibold">
                              {label}
                            </span>
                          </div>
                          <span className="text-[10px] text-muted-foreground font-normal">
                            {description}
                          </span>
                        </Button>
                      ),
                    )}
                  </div>
                </div>
              );
            })}

            {visibleActions.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">
                No care actions available at this stage.
              </p>
            )}

            {lockedUpcoming.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[10px] text-muted-foreground font-semibold flex items-center gap-1">
                  <Lock className="h-3 w-3" /> Coming Up
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {lockedUpcoming.map(
                    ({
                      type,
                      label,
                      icon: Icon,
                      description,
                      color,
                      unlockHint,
                    }) => (
                      <div
                        key={type}
                        className="rounded-md border border-dashed border-border/60 p-3 opacity-60 cursor-not-allowed"
                        title={unlockHint ?? "Locked"}
                      >
                        <div className="flex items-center gap-2 w-full">
                          <Icon className={`h-4 w-4 ${color}`} />
                          <span className="text-sm font-semibold">{label}</span>
                          <Lock className="h-3 w-3 ml-auto text-muted-foreground" />
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {description}
                        </p>
                        {unlockHint && (
                          <p className="text-[10px] text-social-chemistry mt-0.5">
                            {unlockHint}
                          </p>
                        )}
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-social-chemistry/40 bg-gradient-to-br from-social-chemistry/10 via-social-loyalty/5 to-transparent">
          <CardContent className="p-5 text-center space-y-3">
            <Briefcase className="h-8 w-8 mx-auto text-social-chemistry" />
            <div>
              <p className="text-sm font-semibold">
                {child.name} has come of age.
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {child.child_profile_id
                  ? "They are now an independent, playable character — switch from your character menu."
                  : "They are ready to be converted into a playable character with inherited bonuses."}
              </p>
            </div>
            {!child.child_profile_id ? (
              <ComingOfAgeDialog child={{ ...child, inherited_potentials: inherited }} autoPrompt />
            ) : (
              <Badge
                variant="outline"
                className="text-[10px] gap-1 border-social-chemistry/40"
              >
                <Briefcase className="h-3 w-3" /> Linked playable profile
              </Badge>
            )}
          </CardContent>
        </Card>
      )}

      {/* School events / Parent-teacher days + auto-milestones */}
      {!isAdult && liveAge >= 4 && (
        <Card>
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-social-chemistry" /> School
              Events &amp; Milestones
            </CardTitle>
            <ParentTeacherDayDialog
              childId={child.id}
              childName={`${child.name} ${child.surname}`}
            />
          </CardHeader>
          <CardContent className="space-y-2">
            {schoolQuery.isLoading ? <p role="status">Loading school events…</p> :
            schoolQuery.isError ? <p role="alert">School events unavailable. <Button variant="outline" onClick={() => schoolQuery.refetch()}>Retry</Button></p> :
            schoolEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">
                No school events yet.
              </p>
            ) : (
              schoolEvents.slice(0, 8).map((ev) => {
                const isAuto = ev.effects?.auto === true;
                const isMilestone =
                  ev.event_type === "stage_started" ||
                  ev.event_type === "graduation";
                const label =
                  ev.event_type === "stage_started"
                    ? "Stage Started"
                    : ev.event_type === "report_card"
                      ? "Report Card"
                      : ev.event_type === "graduation"
                        ? "Graduation 🎓"
                        : ev.event_type === "parent_teacher_day"
                          ? "Parent-Teacher Day"
                          : ev.event_type.replace(/_/g, "");
                return (
                  <div
                    key={ev.id}
                    className={`rounded-md border p-2 space-y-1 ${isMilestone ? "border-social-chemistry/40 bg-social-chemistry/5" : "border-border/50"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isMilestone ? (
                          <Sparkles className="h-3.5 w-3.5 text-social-chemistry shrink-0" />
                        ) : (
                          <GraduationCap className="h-3.5 w-3.5 text-social-chemistry shrink-0" />
                        )}
                        <span className="text-xs font-semibold capitalize">
                          {label}
                        </span>
                        {ev.subject && (
                          <Badge
                            variant="outline"
                            className="text-[9px] h-4 px-1"
                          >
                            {ev.subject}
                          </Badge>
                        )}
                        {ev.teacher_name && (
                          <span className="text-[10px] text-muted-foreground truncate">
                            · {ev.teacher_name}
                          </span>
                        )}
                      </div>
                      {!isMilestone && ev.rating > 0 && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-3 w-3 ${n <= ev.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    {ev.notes && (
                      <p className="text-[11px] text-muted-foreground italic">
                        "{ev.notes}"
                      </p>
                    )}
                    <p className="text-[10px] text-muted-foreground/70">
                      {isAuto && <span className="mr-1">Auto ·</span>}
                      {formatDistanceToNow(new Date(ev.occurred_at), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      {/* Top potentials */}
      {topPotentials.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-social-chemistry" /> Inherited
              Potentials
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {topPotentials.map(([skill, value]) => (
              <ScoreGauge
                key={skill}
                label={skill.charAt(0).toUpperCase() + skill.slice(1)}
                value={value}
                max={20}
                color="social-chemistry"
                variant="bar"
                size="sm"
              />
            ))}
          </CardContent>
        </Card>
      )}

      {/* Recent interactions */}
      {interactions.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              Recent Interactions
              <span className="text-[10px] font-normal text-muted-foreground">
                Hover any row to see how traits changed the base stats
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <TooltipProvider delayDuration={150}>
              {interactions.slice(0, 8).map((i) => (
                <InteractionRow key={i.id} interaction={i} />
              ))}
            </TooltipProvider>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const STAT_LABELS: Record<string, string> = {
  food: "Food",
  sleep: "Sleep",
  affection: "Affection",
  learning: "Learning",
  mood: "Mood",
  stability: "Stability",
  bond: "Bond",
};

function fmtSigned(n: number): string {
  if (!n) return "0";
  return n > 0 ? `+${n}` : `${n}`;
}

function InteractionRow({ interaction }: { interaction: ChildInteraction }) {
  const eff = interaction.effects ?? {};
  const base: Record<string, number> = eff.base ?? {};
  const traitDelta: Record<string, number> = eff.trait_delta ?? {};
  const synergyDelta: Record<string, number> = eff.synergy_delta ?? {};
  const final: Record<string, number> = eff.final ?? {};
  const triggeredTraits: string[] = Array.isArray(eff.traits) ? eff.traits : [];
  const synergies: Array<{
    key: string;
    label: string;
    flavor?: string;
    bonus?: Record<string, number>;
  }> = Array.isArray(eff.synergies) ? eff.synergies : [];

  // Fallback: legacy rows lacking breakdown — derive a single final summary
  const hasBreakdown =
    Object.keys(base).length > 0 ||
    Object.keys(traitDelta).length > 0 ||
    Object.keys(synergyDelta).length > 0;
  const finalKeys =
    Object.keys(final).length > 0
      ? Object.keys(final)
      : Object.keys(eff).filter((k) => typeof eff[k] === "number");
  const finalView: Record<string, number> =
    Object.keys(final).length > 0
      ? final
      : Object.fromEntries(finalKeys.map((k) => [k, eff[k] as number]));

  const allStats = Array.from(
    new Set([
      ...Object.keys(base),
      ...Object.keys(traitDelta),
      ...Object.keys(synergyDelta),
      ...Object.keys(finalView),
    ]),
  ).filter((s) => STAT_LABELS[s]);

  const finalSummary = Object.entries(finalView)
    .filter(([, v]) => v !== 0)
    .slice(0, 4)
    .map(([k, v]) => `${fmtSigned(v)} ${STAT_LABELS[k] ?? k}`)
    .join(",");

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center justify-between gap-2 text-xs py-1 border-b border-border/40 last:border-0 cursor-help">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-medium capitalize">
              {interaction.interaction_type.replace(/_/g, "")}
            </span>
            {triggeredTraits.length > 0 && (
              <Badge
                variant="outline"
                className="text-[9px] h-4 px-1 gap-0.5 border-social-chemistry/40"
              >
                <Sparkles className="h-2.5 w-2.5 text-social-chemistry" />
                {triggeredTraits.length}
              </Badge>
            )}
            {synergies.length > 0 && (
              <Badge
                variant="outline"
                className="text-[9px] h-4 px-1 border-amber-400/40 text-amber-500"
              >
                ✨ {synergies.length}
              </Badge>
            )}
            {finalSummary && (
              <span className="text-[10px] text-muted-foreground truncate hidden sm:inline">
                · {finalSummary}
              </span>
            )}
          </div>
          <span className="text-muted-foreground shrink-0">
            {formatDistanceToNow(new Date(interaction.created_at), {
              addSuffix: true,
            })}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-[320px] p-0">
        <div className="p-2 space-y-1.5">
          <p className="text-xs font-semibold capitalize">
            {interaction.interaction_type.replace(/_/g, "")} — Outcome Breakdown
          </p>
          {hasBreakdown && allStats.length > 0 ? (
            <div className="space-y-0.5">
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-2 text-[10px] text-muted-foreground border-b border-border/50 pb-0.5">
                <span>Stat</span>
                <span className="text-right">Base</span>
                <span className="text-right">Traits</span>
                <span className="text-right">Synergy</span>
                <span className="text-right">Final</span>
              </div>
              {allStats.map((stat) => {
                const b = base[stat] ?? 0;
                const td = traitDelta[stat] ?? 0;
                const sd = synergyDelta[stat] ?? 0;
                const f = finalView[stat] ?? b + td + sd;
                if (b === 0 && td === 0 && sd === 0 && f === 0) return null;
                return (
                  <div
                    key={stat}
                    className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-x-2 text-[11px]"
                  >
                    <span className="text-foreground/90">
                      {STAT_LABELS[stat]}
                    </span>
                    <span className="text-right text-muted-foreground">
                      {fmtSigned(b)}
                    </span>
                    <span
                      className={`text-right ${td > 0 ? "text-social-chemistry" : td < 0 ? "text-destructive" : "text-muted-foreground/60"}`}
                    >
                      {fmtSigned(td)}
                    </span>
                    <span
                      className={`text-right ${sd > 0 ? "text-amber-500" : sd < 0 ? "text-destructive" : "text-muted-foreground/60"}`}
                    >
                      {fmtSigned(sd)}
                    </span>
                    <span
                      className={`text-right font-semibold ${f > 0 ? "text-foreground" : f < 0 ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      {fmtSigned(f)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              {finalSummary || "No stat changes recorded."}
            </p>
          )}

          {triggeredTraits.length > 0 && (
            <div className="pt-1 border-t border-border/50">
              <p className="text-[10px] tracking-wide text-muted-foreground mb-0.5">
                Traits that modified this
              </p>
              <div className="flex flex-wrap gap-1">
                {triggeredTraits.map((t) => (
                  <Badge
                    key={t}
                    variant="outline"
                    className="text-[9px] h-4 px-1 capitalize border-social-chemistry/40"
                  >
                    {t}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {synergies.length > 0 && (
            <div className="pt-1 border-t border-border/50 space-y-0.5">
              <p className="text-[10px] tracking-wide text-amber-500 mb-0.5">
                Synergies triggered
              </p>
              {synergies.map((s) => (
                <div key={s.key} className="text-[10px]">
                  <span className="font-semibold text-amber-500">
                    {s.label}
                  </span>
                  {s.bonus && (
                    <span className="text-muted-foreground">
                      {""}—{""}
                      {Object.entries(s.bonus)
                        .filter(([, v]) => Number(v) !== 0)
                        .map(
                          ([k, v]) =>
                            `${fmtSigned(Number(v))} ${STAT_LABELS[k] ?? k}`,
                        )
                        .join(",")}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {!hasBreakdown && (
            <p className="text-[9px] text-muted-foreground/70 pt-1 border-t border-border/50">
              Older interaction — only the final result is stored.
            </p>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
