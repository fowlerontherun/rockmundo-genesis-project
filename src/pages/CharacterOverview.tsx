import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { Home, GraduationCap, History } from "lucide-react";
import { Link } from "react-router-dom";
import { HubLayout } from "@/components/hub/HubLayout";
import { characterHubNavigation } from "@/config/hubNavigation";
import { Activity, Backpack, Cake, Heart, Palette, Sparkles, User, Users, Wallet } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth-context";
import { useGameData } from "@/hooks/useGameData";
import { useGameCalendar } from "@/hooks/useGameCalendar";
import { calculateCharacterAgeFromAnchor, getMonthName } from "@/utils/gameCalendar";
import { PinnedBadgesPanel } from "@/components/achievements/PinnedBadgesPanel";



export default function CharacterOverview() {
  const { user, loading: authLoading } = useAuth();
  const { profile, skillProgress, activityStatus, activities, xpWallet, loading, error, refetch } = useGameData();
  const { data: calendar } = useGameCalendar();

  const hubProps = {
    title: "Character",
    description: "Manage your artist identity, progression, wellness and possessions.",
    icon: Users,
    overviewPath: "/character",
    navigation: characterHubNavigation,
    actions: [{ label: "Edit character", path: "/my-character", variant: "outline" as const }],
  };

  if (authLoading || loading) {
    return (
      <HubLayout
        {...hubProps}
        state={{ type: "loading", title: "Loading Character Overview", description: "Fetching your active character snapshot..." }}
      >
        <span />
      </HubLayout>
    );
  }

  if (!user) {
    return (
      <HubLayout
        {...hubProps}
        state={{
          type: "empty",
          title: "Sign in to view your character",
          description: "Character overview is available after you log in and choose an active character.",
          action: <Button asChild><Link to="/auth">Sign in</Link></Button>,
        }}
      >
        <span />
      </HubLayout>
    );
  }

  if (error) {
    return (
      <HubLayout
        {...hubProps}
        state={{ type: "error", title: "Character overview could not be loaded", description: error, onRetry: () => void refetch() }}
      >
        <span />
      </HubLayout>
    );
  }

  if (!profile) {
    return (
      <HubLayout
        {...hubProps}
        state={{
          type: "empty",
          title: "No active character found",
          description: "Create or switch to a character before using Character tools.",
          action: <Button asChild><Link to="/characters">Manage characters</Link></Button>,
        }}
      >
        <span />
      </HubLayout>
    );
  }

  const ageProfile = profile as any;
  const characterAge = calendar
    ? calculateCharacterAgeFromAnchor(ageProfile, calendar)
    : Math.max(16, Number(ageProfile.age_anchor_age ?? ageProfile.age ?? 16));
  const birthdayMonth = Number(ageProfile.birth_game_month ?? 0);
  const birthdayDay = Number(ageProfile.birth_game_day ?? 0);
  const birthdayLabel = birthdayMonth > 0 && birthdayDay > 0
    ? `${getMonthName(birthdayMonth)} ${birthdayDay}`
    : "Not set";
  const isBirthday = Boolean(calendar && birthdayMonth === calendar.gameMonth && birthdayDay === calendar.gameDay);
  const displayName = profile.display_name || profile.username || "Unknown Artist";
  const topSkills = [...(skillProgress ?? [])]
    .sort((a, b) => (b.current_level ?? 0) - (a.current_level ?? 0) || (b.current_xp ?? 0) - (a.current_xp ?? 0))
    .slice(0, 4);
  const recentEvents = (activities ?? []).slice(0, 3);

  return (
    <HubLayout {...hubProps}>
    <div className="space-y-6">
      <section className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-card p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-24 w-24 shrink-0 border-2 border-primary/30">
              <AvatarImage src={profile.avatar_url || undefined} alt={displayName} />
              <AvatarFallback><User className="h-9 w-9" aria-hidden /></AvatarFallback>
            </Avatar>
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant="outline">Career level {profile.level == null ? "unavailable" : `${profile.level}/100`}</Badge>
                <Badge variant="secondary"><Cake className="mr-1 h-3 w-3" />Age {characterAge}</Badge>
                {isBirthday && <Badge>🎂 Birthday today</Badge>}
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold break-words tracking-tight">{displayName}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Age {characterAge} · Birthday {birthdayLabel}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link to="/my-character">Edit character</Link></Button>
            <Button asChild><Link to="/wellness">Open Wellness</Link></Button>
          </div>
        </div>
      </section>


      <section aria-label="Character management" className="space-y-3">
        <h2 className="text-lg font-semibold">Your life</h2>
        <OverviewGrid>
          <OverviewPanel title="Wellness" icon={Heart} to="/wellness" value={profile.health == null ? "Unavailable" : `Health ${profile.health}%`} description={profile.energy == null ? "Manage recovery" : `Energy ${profile.energy}%`} />
          <OverviewPanel title="Skills & progression" icon={Sparkles} to="/skills" value={xpWallet?.skill_xp_balance ?? xpWallet?.xp_balance ?? "Unavailable"} description="Available skill XP" />
          <OverviewPanel title="Education" icon={GraduationCap} to="/education" description="Courses and training" />
          <OverviewPanel title="Personal finances" icon={Wallet} to="/finances" description="Accounts and obligations" />
          <OverviewPanel title="Family" icon={Users} to="/family/timeline" description="Family milestones and history" />
          <OverviewPanel title="Property" icon={Home} to="/housing" description="Homes and accommodation" />
          <OverviewPanel title="Inventory" icon={Backpack} to="/inventory" description="Items and possessions" />
          <OverviewPanel title="Wardrobe" icon={Palette} to="/clothing-shop" description="Clothing and appearance" />
          <OverviewPanel title="Legacy" icon={History} to="/legacy" description="Career history and milestones" />
        </OverviewGrid>
      </section>
      <OverviewPanel title="Current activity" icon={Activity} to="/schedule/current" value={activityStatus?.status ?? "No current activity"} description={activityStatus?.started_at ? `Started ${new Date(activityStatus.started_at).toLocaleString()}` : "View your schedule"} />
      {profile.id && <PinnedBadgesPanel profileId={profile.id} isOwn />}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Skills summary</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {topSkills.length ? topSkills.map((skill) => (
              <div key={skill.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <span className="font-medium">{skill.skill_slug.replace(/[-_]/g, " ")}</span>
                <Badge variant="secondary">Level {skill.current_level ?? 0}</Badge>
              </div>
            )) : <p className="text-sm text-muted-foreground">No skill progress has been recorded yet.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent events</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {recentEvents.length ? recentEvents.map((event) => (
              <div key={event.id} className="rounded-lg border p-3">
                <p className="text-sm font-medium">{event.message}</p>
                {event.created_at ? <p className="text-xs text-muted-foreground">{new Date(event.created_at).toLocaleString()}</p> : null}
              </div>
            )) : <p className="text-sm text-muted-foreground">No recent character events are available.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
    </HubLayout>
  );
}
