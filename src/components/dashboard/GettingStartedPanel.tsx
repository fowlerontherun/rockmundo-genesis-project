import { StarterRewardsError } from "@/components/recording/StarterRewardsError";
import { MusicalProfileSetup } from "@/features/player-discovery/MusicalProfileSetup";
import { useMemo } from "react";
import { useFirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CheckCircle2, Circle, Compass, Music2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { PageErrorState, PageLoadingState } from "@/components/ui/page-state";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface GettingStartedPanelProps {
  profile: any;
  userId?: string | null;
  accountCreatedAt?: string | null;
}

interface OnboardingSnapshot {
  skillRows: number;
  projectCount: number;
  songCount: number;
  recordingCount: number;
  activityCount: number;
  bandCount: number;
  releasedCount?: number;
}

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  href: string;
  cta: string;
  completed: boolean;
  optional?: boolean;
}

export function buildSteps(profile: any, snapshot: OnboardingSnapshot): OnboardingStep[] {
  const hasProfileBasics = Boolean(profile?.display_name || profile?.username) && Boolean(profile?.age || profile?.gender || profile?.current_city_id || profile?.city_id);
  const hasSkills = snapshot.skillRows > 0;
  const hasSong = snapshot.songCount > 0;
  const hasStartedSong = hasSong || snapshot.projectCount > 0;
  const hasBookedActivity = snapshot.activityCount > 0;
  const hasBand = snapshot.bandCount > 0;
  const hasRecording = snapshot.recordingCount > 0;
  const hasRelease = (snapshot.releasedCount ?? 0) > 0;

  const steps: OnboardingStep[] = [
    {
      id: "profile",
      title: "Confirm your character setup",
      description: "Make sure your artist name, identity, and home city are ready before you start making music.",
      href: "/characters",
      cta: "Review character",
      completed: hasProfileBasics,
    },
    {
      id: "skills",
      title: "Review your starter skills",
      description: "Check which musical skills you already have, then choose what to practise or learn first.",
      href: "/skills",
      cta: "Open skills",
      completed: hasSkills,
    },
    {
      id: "song",
      title: "Start your first song",
      description: "Create a song using Basic Song, then start a writing session. Eligible new accounts can finish their first song in one session.",
      href: "/songwriting",
      cta: "Create a song",
      completed: hasStartedSong,
    },
    {
      id: "activity",
      title: "Book your first activity",
      description: "Add a lesson, practice session, work shift, or music activity to your schedule so time has a clear next step.",
      href: "/schedule",
      cta: "Open schedule",
      completed: hasBookedActivity,
    },
  ];

  // Starting a project is worth celebrating, but it is not the same as having
  // a playable song. Unlock a second, actionable milestone once writing begins.
  if (hasStartedSong) {
    steps.splice(3, 0, {
      id: "finish-song",
      title: "Finish your first song",
      description: "Finish the session and save your song to your private catalog. Eligible beginners then unlock their rehearsal drink and free studio pass.",
      href: "/songwriting",
      cta: hasSong ? "View your song" : "Continue writing",
      completed: hasSong,
    });
  }

  // A written song is not yet a recording. Keep the studio step visible until
  // a recorded/released song is present in the character’s own catalog.
  if (hasSong || hasRecording) {
    steps.splice(steps.findIndex((step) => step.id === "activity"), 0, {
      id: "record-song",
      title: "Record your first song",
      description: hasRecording
        ? "Your first recording is ready. You can now prepare a release."
        : "Use your starter rewards if available, or choose your finished song and book a recording session.",
      href: "/recording-studio",
      cta: hasRecording ? "View recordings" : "Open recording studio",
      completed: hasRecording,
    });
  }

  if (hasRecording) {
    steps.push({
      id: "release",
      title: "Prepare your first release",
      description: "You have recorded music. Move it toward a release when you are ready.",
      href: "/release-manager",
      cta: "Open releases",
      completed: hasRelease,
    });
  }
  if (hasBand || hasStartedSong) {
    steps.push({
      id: "band",
      title: "Join or create a band",
      description: "A band is optional early on, but it unlocks rehearsals, gigs, and collaboration.",
      href: "/band",
      cta: "Open band page",
      completed: hasBand,
      optional: true,
    });
  }

  return steps;
}

// This is an invitation, not a grant or an authoritative eligibility check.
export function shouldPreviewFirstRecord(accountCreatedAt: string | null | undefined, snapshot: Pick<OnboardingSnapshot, 'songCount' | 'recordingCount'>, now = Date.now()): boolean {
  const created = Date.parse(accountCreatedAt ?? '');
  return Number.isFinite(created) && now >= created && now - created < 7 * 24 * 60 * 60 * 1000 && snapshot.songCount === 0 && snapshot.recordingCount === 0;
}

export function GettingStartedPanel({ profile, userId, accountCreatedAt }: GettingStartedPanelProps) {
  const profileId = profile?.id;
  const { rewards, redeemDrink } = useFirstSongStarterRewards(profileId);
  const starter = rewards.data;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["getting-started", userId, profileId],
    enabled: !!userId && !!profileId,
    staleTime: 30_000,
    queryFn: async (): Promise<OnboardingSnapshot> => {
      const [skillsResult, projectsResult, songsResult, recordingsResult, activitiesResult, bandsResult, releasesResult] = await Promise.all([
        (supabase as any).from("player_skills").select("id", { count: "exact", head: true }).eq("user_id", userId),
        (supabase as any).from("songwriting_projects").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
        (supabase as any).from("songs").select("id", { count: "exact", head: true }).eq("profile_id", profileId).or("archived.is.null,archived.eq.false"),
        (supabase as any).from("songs").select("id", { count: "exact", head: true }).eq("profile_id", profileId).in("status", ["recorded", "released"]).or("archived.is.null,archived.eq.false"),
        (supabase as any).from("player_scheduled_activities").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
        (supabase as any).from("band_members").select("band_id", { count: "exact", head: true }).eq("profile_id", profileId).eq("member_status", "active"),
        (supabase as any).from("songs").select("id", { count: "exact", head: true }).eq("profile_id", profileId).eq("status", "released").or("archived.is.null,archived.eq.false"),
      ]);
      const failed = [skillsResult, projectsResult, songsResult, recordingsResult, activitiesResult, bandsResult, releasesResult].find((result: any) => result.error);
      if (failed?.error) throw failed.error;
      return {
        skillRows: skillsResult.count ?? 0,
        projectCount: projectsResult.count ?? 0,
        songCount: songsResult.count ?? 0,
        recordingCount: recordingsResult.count ?? 0,
        activityCount: activitiesResult.count ?? 0,
        bandCount: bandsResult.count ?? 0,
        releasedCount: releasesResult.count ?? 0,
      };
    },
  });

  const steps = useMemo(() => buildSteps(profile, data ?? { skillRows: 0, projectCount: 0, songCount: 0, recordingCount: 0, activityCount: 0, bandCount: 0 }), [data, profile]);
  const requiredSteps = steps.filter((step) => !step.optional);
  const completedRequired = requiredSteps.filter((step) => step.completed).length;
  const isEstablished = (profile?.level ?? 1) >= 4 || (profile?.fame ?? 0) >= 100;
  const hasStartedSong = (data?.projectCount ?? 0) > 0 || (data?.songCount ?? 0) > 0;
  const isComplete = completedRequired === requiredSteps.length && hasStartedSong && ((data?.activityCount ?? 0) > 0 || isEstablished);

  if (!profileId || isComplete || (isEstablished && (data?.recordingCount ?? 0) > 0)) return null;
  if (isLoading) return <PageLoadingState title="Loading first steps" description="Checking your character, skills, songs, band, and schedule progress..." />;
  if (error) return <PageErrorState title="First steps could not be loaded" description="You can still start with skills, songwriting, or the schedule from the dashboard links." onRetry={() => void refetch()} />;

  const progress = Math.round((completedRequired / Math.max(1, requiredSteps.length)) * 100);
  const previewStarter = !!data && !rewards.isError && starter?.eligible === false && shouldPreviewFirstRecord(accountCreatedAt, data);
  const starterPending = previewStarter || (starter?.eligible && !starter.writingComplete);
  const nextStep = steps.find((step) => step.id === 'profile' && !step.completed)
    ?? (starterPending ? steps.find(step => ['song', 'finish-song'].includes(step.id) && !step.completed) : undefined)
    ?? steps.find((step) => !step.completed && !step.optional) ?? steps[0];

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Compass className="h-4 w-4 text-primary" />
            Getting Started
          </CardTitle>
          <CardDescription>Follow these first steps from character setup to writing, recording and releasing your first song.</CardDescription>
        </div>
        <Button asChild size="sm"><Link to={previewStarter && nextStep.id === 'song' && data?.projectCount === 0 ? '/songwriting?basic=1' : nextStep.href}>{nextStep.cta}</Link></Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {previewStarter && (
          <section className="rounded-lg border border-primary/30 bg-card p-3 space-y-3" aria-label="First record invitation">
            <h3 className="text-base font-semibold">Make your first record</h3>
            <p className="text-sm">Eligible new accounts can write a first song in one session, rehearse it instantly with the Backstage Energy Drink, and book a free four-hour solo demo.</p>
            <p className="text-xs text-muted-foreground">The game confirms eligibility when you start your first writing session. No premium purchase or paid AI audio is needed.</p>
            <Button asChild size="sm"><Link to={data.projectCount === 0 ? '/songwriting?basic=1' : '/songwriting'}>{data.projectCount === 0 ? 'Write your first song' : 'Continue your song'}</Link></Button>
          </section>
        )}
        {rewards.isError ? <StarterRewardsError rewards={rewards} /> : starter?.eligible && (
          <section className="rounded-lg border border-primary/30 bg-card p-3 space-y-2" aria-label="First song starter rewards">
            <h3 className="text-sm font-semibold">Make your first record</h3>
            {!starter.writingComplete && <p className="text-xs text-muted-foreground">Finish your beginner songwriting session to unlock your starter rewards.</p>}
            {starter.writingComplete && !starter.songId && <p className="text-xs text-muted-foreground">Finish saving your first solo song in songwriting to unlock your drink and studio pass.</p>}
            <div className="text-sm font-medium">Backstage Energy Drink</div>
            <p className="text-xs text-muted-foreground">One use brings your first solo song to 100% rehearsal.</p>
            {starter.drinkAvailable && starter.songId && <Button size="sm" variant="outline" disabled={redeemDrink.isPending} onClick={() => redeemDrink.mutate(starter.songId!)}>Use drink on {starter.songTitle}</Button>}
            {starter.rehearsalPercent === 100 && <p className="text-xs font-medium">Rehearsal: 100% — ready to record.</p>}
            {redeemDrink.isError && <p role="alert" className="text-xs text-destructive">{redeemDrink.error.message}</p>}
            <div className="text-sm font-medium">Starter Studio Pass</div>
            <p className="text-xs text-muted-foreground">One free four-hour solo demo. Choose a local studio and time; the free-recording shortcut sets the rest up for you.</p>
            {starter.passAvailable && <Button asChild size="sm"><Link to="/recording-studio">Book your free recording</Link></Button>}
            {starter.passUsed && <p className="text-xs text-muted-foreground">Pass redeemed — check your recording schedule.</p>}
          </section>
        )}
        <div aria-label="Getting started progress" aria-valuemin={0} aria-valuemax={requiredSteps.length} aria-valuenow={completedRequired} role="progressbar">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>{completedRequired} of {requiredSteps.length} required steps complete</span>
            <span>{progress}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>
        <ol className="space-y-2">
          {steps.map((step, index) => {
            const Icon = step.completed ? CheckCircle2 : (step.id === "song" || step.id === "finish-song" || step.id === "record-song") ? Music2 : Circle;
            return (
              <li key={step.id} className={cn("rounded-lg border bg-card/70 p-3", step.completed && "opacity-75")}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 gap-3">
                    <Icon className={cn("mt-0.5 h-4 w-4 flex-shrink-0", step.completed ? "text-emerald-500" : "text-primary")} />
                    <div>
                      <h3 className="text-sm font-semibold">{index + 1}. {step.title}{step.optional ? " (optional)" : ""}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{step.description}</p>
                    </div>
                  </div>
                  <Button asChild size="sm" variant={step.completed ? "outline" : "default"} className="shrink-0"><Link to={step.href}>{step.completed ? "Review" : step.cta}</Link></Button>
                </div>
              </li>
            );
          })}
        </ol>
        <MusicalProfileSetup userId={userId} profileId={profileId} />
      </CardContent>
    </Card>
  );
}
