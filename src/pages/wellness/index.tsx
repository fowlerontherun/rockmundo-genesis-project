import { uiV2Class } from "@/config/uiV2";
import { LifeNavigation } from "@/components/character/LifeNavigation";
import { useSectionTab } from "@/hooks/useSectionTab";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useMemo, useState } from "react";
import { Activity, AlertTriangle, Dumbbell, Heart, Sparkles, Wine } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { CharacterDevelopmentNav } from "@/components/character/CharacterDevelopmentNav";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";

import WellnessVitalsPanel from "@/components/wellness/WellnessVitalsPanel";
import ActivityCard from "@/components/wellness/ActivityCard";
import AilmentsPanel from "@/components/wellness/AilmentsPanel";
import LifestylePickerPanel from "@/components/wellness/LifestylePickerPanel";
import HabitsPanel from "@/components/wellness/HabitsPanel";
import TourRecoveryPanel from "@/components/wellness/TourRecoveryPanel";
import WellnessProfessionalsPanel from "@/components/wellness/WellnessProfessionalsPanel";
import TimeAwayBookingPanel from "@/components/wellness/TimeAwayBookingPanel";
import { usePlayerLifestyle, useLifestyleCatalog } from "@/hooks/useWellnessLifestyle";

import { useGameData } from "@/hooks/useGameData";
import { useWellnessState } from "@/hooks/useWellnessState";
import type { WellnessCategory } from "@/lib/api/wellnessActivities";

const CATEGORIES: {
  key: WellnessCategory;
  label: string;
  icon: JSX.Element;
  blurb: string;
}[] = [
  { key: "recovery", label: "Recovery", icon: <Heart className="h-4 w-4" />, blurb: "Rest, sleep and unwind — restores mood and energy." },
  { key: "fitness", label: "Fitness", icon: <Dumbbell className="h-4 w-4" />, blurb: "Train your body — builds long-term health and stamina." },
  { key: "medical", label: "Medical", icon: <Sparkles className="h-4 w-4" />, blurb: "See a professional — treats ailments and prevents injury." },
  { key: "indulgence", label: "Indulgence", icon: <Wine className="h-4 w-4" />, blurb: "Party and unwind — great mood boost, but risky." },
];

const WellnessPage = () => {
  const { profile } = useGameData();
  const profileId = profile?.id ?? null;
  const { catalog, cooldowns, ailments, blocks, vitals, loading, error, catalogError, supplementalError, refresh, perform } = useWellnessState(profileId);
  const [performing, setPerforming] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useSectionTab<WellnessCategory>("recovery", CATEGORIES.map((category) => category.key));

  const cooldownMap = useMemo(
    () => new Map(cooldowns.map((c) => [c.catalog_slug, c])),
    [cooldowns],
  );

  const grouped = useMemo(() => {
    const g: Record<WellnessCategory, typeof catalog> = { recovery: [], fitness: [], medical: [], indulgence: [] };
    catalog.forEach((e) => g[e.category]?.push(e));
    return g;
  }, [catalog]);

  const handlePerform = async (slug: string) => {
    if (error || catalogError || supplementalError) { toast.error("Refresh wellness before performing an activity."); return; }
    setPerforming(slug);
    try {
      const res = await perform(slug);
      const entry = catalog.find((c) => c.slug === slug);
      toast.success(`${entry?.name ?? "Activity"} complete`, {
        description: res.ailments.length ? `Side effect: ${res.ailments.join(", ")}` : "Stats updated.",
      });
    } catch (e: any) {
      toast.error(e?.message ?? "Couldn't perform activity");
    } finally {
      setPerforming(null);
    }
  };

  if (!profileId) {
    return (
      <div className="space-y-4 p-6">
        <Alert>
          <AlertTitle>No active character</AlertTitle>
          <AlertDescription>Create or select a character to manage wellness.</AlertDescription>
        </Alert>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!vitals) {
    return (
      <div className="space-y-4 p-6">
        <Alert>
          <AlertTitle>Wellness data unavailable</AlertTitle>
          <AlertDescription>Vitals couldn't load. <Button variant="outline" size="sm" onClick={() => void refresh()}>Retry</Button></AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className={uiV2Class ? "rm-ui-v2 space-y-3 p-3" : "space-y-6 p-4 lg:p-6"}>
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-display text-xs text-muted-foreground">Lifestyle</p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Wellness</h1>
          <p className="text-sm text-muted-foreground">
            Pick a lifestyle, manage vitals, and treat ailments. Poor wellness blocks gigs, tours and studio work.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ActiveLifestyleBadge />
          {blocks.length > 0 && (
            <Badge variant="destructive" className="gap-1">
              <AlertTriangle className="h-3 w-3" /> {blocks.length} block{blocks.length > 1 ? "s" : ""}
            </Badge>
          )}
        </div>
      </header>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load wellness</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {uiV2Class && <LifeNavigation current="Wellness" />}
      <CharacterDevelopmentNav current="wellness" />
      {(catalogError || supplementalError) && <Alert variant="destructive"><AlertTitle>Some wellness information is unavailable</AlertTitle><AlertDescription>Activities, cooldowns or restrictions could not be verified. <Button size="sm" variant="outline" onClick={() => void refresh()}>Retry</Button></AlertDescription></Alert>}
      <WellnessVitalsPanel vitals={vitals} fame={profile?.fame ?? 0} />



      {blocks.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" /> Active Blocks
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {blocks.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-3">
                <span>{b.reason}</span>
                <span className="text-xs text-muted-foreground">
                  until {new Date(b.expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <AilmentsPanel ailments={ailments} catalog={catalog} onTreat={handlePerform} />

      <details className="rounded-xl border bg-card p-4"><summary className="cursor-pointer font-semibold">Lifestyle and long-term habits</summary><div className="mt-4 space-y-4"><LifestylePickerPanel /><HabitsPanel profileId={profileId} /></div></details>

      <WellnessProfessionalsPanel />

      <TimeAwayBookingPanel />

      <TourRecoveryPanel />

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-primary" /> Activities
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Pick an activity to perform now. Daily cap: 8 actions · max 2 indulgences per day.
          </p>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as WellnessCategory)}>
            <SummaryTabsList label="index sections" className="grid-cols-2">
              {CATEGORIES.map((c) => (
                <SummaryTab key={c.key} tab={c.key} title={c.label} description={c.blurb} icon={Activity} />
              ))}
            </SummaryTabsList>
            {CATEGORIES.map((c) => (
              <TabsContent key={c.key} value={c.key} className="mt-4">
                <p className="mb-3 text-xs text-muted-foreground">{c.blurb}</p>
                {grouped[c.key].length === 0 ? (
                  <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                    No {c.label.toLowerCase()} activities available yet.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {grouped[c.key].map((entry) => (
                      <ActivityCard
                        key={entry.id}
                        entry={entry}
                        cooldown={cooldownMap.get(entry.slug)}
                        vitals={vitals}
                        fame={profile?.fame ?? 0}
                        performing={performing === entry.slug}
                        onPerform={handlePerform}
                      />
                    ))}
                  </div>
                )}
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

const ActiveLifestyleBadge = () => {
  const { data: current } = usePlayerLifestyle();
  const { data: catalog } = useLifestyleCatalog();
  if (!current) return null;
  const entry = catalog?.find((c) => c.slug === current.lifestyle_slug);
  if (!entry) return null;
  return (
    <Badge variant="outline" className="gap-1 border-primary/40 bg-primary/5 text-primary">
      <Sparkles className="h-3 w-3" /> {entry.name}
    </Badge>
  );
};

export default WellnessPage;

