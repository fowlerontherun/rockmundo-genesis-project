import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, HeartPulse, Zap } from "lucide-react";
import { toast } from "sonner";
import { createScheduledActivity } from "@/hooks/useActivityBooking";
import { useGameData } from "@/hooks/useGameData";
import { usePracticeSkill, useSkillPracticeRestrictions } from "@/hooks/useSkillPractice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileEntityCard, MobileErrorState, MobilePageShell, MobileSectionCard, MobileSectionHeader, MobileStatusBadge } from "./MobilePrimitives";

import { useMobileOnline, isMobileOnline } from "../hooks/useMobileOnline";
import { nextWholeHour, tomorrowMorning, readLastPractice, rememberPractice } from "./mobilePracticePreferences";

function toLocalInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const humanise = (value: string) => value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function MobileBook({ profileId, onBack, recoveryOnly = false }: { profileId?: string | null; onBack: () => void; recoveryOnly?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile, skillProgress, loading } = useGameData();
  const profileReady = !!profileId && profile?.id === profileId && !loading;
  const online = useMobileOnline();
  const practice = usePracticeSkill({ immediateOnly: true });
  const submitLock = useRef(false);
  const [bookingUnconfirmed, setBookingUnconfirmed] = useState(false);
  const [when, setWhen] = useState(() => toLocalInputValue(nextWholeHour()));
  const [durationHours, setDurationHours] = useState("1");
  const [bookingRecovery, setBookingRecovery] = useState(false);
  const [skillSlug, setSkillSlug] = useState(() => readLastPractice(profileId));
  const [savedSkill, setSavedSkill] = useState(() => readLastPractice(profileId));

  const selectedDate = useMemo(() => {
    const parsed = new Date(when);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [when]);
  const restrictions = useSkillPracticeRestrictions(recoveryOnly ? undefined : profileId ?? undefined, selectedDate);

  const skillOptions = useMemo(() => (profileReady ? (skillProgress ?? []) : [])
    .map((row) => ({ slug: String(row?.skill_slug ?? "").trim(), level: Number(row?.current_level ?? 0) }))
    .filter((row) => row.slug && Number.isFinite(row.level) && row.level >= 1)
    .sort((a, b) => b.level - a.level), [profileReady, skillProgress]);

  const selectedSkill = skillOptions.find((skill) => skill.slug === skillSlug) ?? skillOptions[0];
  const lastSkillAvailable = skillOptions.some((skill) => skill.slug === savedSkill);
  const futureTime = Number.isFinite(Date.parse(when)) && Date.parse(when) > Date.now();
  const busy = practice.isPending || bookingRecovery;
  const canBookPractice = online && !bookingUnconfirmed && profileReady && !!selectedSkill && futureTime && !busy &&
    restrictions.data?.canPractice === true && !restrictions.isError && !restrictions.isFetching;

  const recoveryWindow = useMemo(() => {
    const start = new Date(when);
    if (Number.isNaN(start.getTime())) return null;
    const hours = Number(durationHours);
    if (!Number.isFinite(hours) || hours <= 0) return null;
    return { start, end: new Date(start.getTime() + hours * 60 * 60 * 1000) };
  }, [durationHours, when]);

  const refreshSchedules = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["mobile-day-schedule"] }),
    queryClient.invalidateQueries({ queryKey: ["scheduled-activities"] }),
    queryClient.invalidateQueries({ queryKey: ["week-scheduled-activities"] }),
  ]);

  const bookPractice = () => {
    if (!isMobileOnline() || submitLock.current || !profileId || !canBookPractice || !selectedSkill) return;
    const scheduledStart = new Date(when);
    if (!Number.isFinite(scheduledStart.getTime()) || scheduledStart.getTime() <= Date.now()) {
      toast.error("Choose a future start time.");
      return;
    }
    submitLock.current = true;
    practice.mutate(
      { skillSlug: selectedSkill.slug, skillName: humanise(selectedSkill.slug), scheduledStart, expectedProfileId: profileId },
      {
        onSuccess: async () => {
          rememberPractice(profileId, selectedSkill.slug);
          setSavedSkill(selectedSkill.slug);
          void refreshSchedules().catch(() => undefined);
          navigate("/mobile");
        },
        onError: () => { setBookingUnconfirmed(true); void refreshSchedules().catch(() => undefined); },
        onSettled: () => { submitLock.current = false; },
      },
    );
  };

  const bookRecovery = async () => {
    if (!isMobileOnline() || bookingUnconfirmed || submitLock.current || !profileId || !profileReady || !recoveryWindow || busy) return;
    if (recoveryWindow.start.getTime() <= Date.now()) {
      toast.error("Choose a future start time.");
      return;
    }
    submitLock.current = true;
    setBookingRecovery(true);
    try {
      await createScheduledActivity({
        expectedProfileId: profileId,
        activityType: "health",
        scheduledStart: recoveryWindow.start,
        scheduledEnd: recoveryWindow.end,
        title: "Recovery time",
        description: "Scheduled personal recovery time",
        metadata: { mobile_booking: true, source: "mobile_companion" },
      });
      void refreshSchedules().catch(() => undefined);
      toast.success("Recovery time booked");
      navigate("/mobile");
    } catch (error) {
      setBookingUnconfirmed(true);
      void refreshSchedules().catch(() => undefined);
      toast.error(error instanceof Error ? error.message : "Recovery booking not confirmed");
    } finally {
      submitLock.current = false;
      setBookingRecovery(false);
    }
  };

  return (
    <MobilePageShell>
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back to schedule" className="rm-tap flex h-10 w-10 items-center justify-center rounded-full border">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <MobileSectionHeader eyebrow="Companion" title={recoveryOnly ? "Plan recovery" : "Book activity"} description={recoveryOnly ? "Choose a time and duration, then confirm your booking." : "Schedule supported daily activities from mobile."} />
      </div>

      {!online && <p role="status" className="rounded-xl border border-amber-500/30 p-3 text-sm">You are offline. Reconnect to confirm a booking. No booking is queued.</p>}
      {bookingUnconfirmed && <div role="alert" className="space-y-2 rounded-xl border border-amber-500/30 p-3 text-sm"><p>The booking was not confirmed. Check the selected day in your schedule before trying again.</p><Button variant="outline" className="min-h-11 w-full" onClick={onBack}>Review schedule</Button></div>}
      {!recoveryOnly && <MobileSectionCard title="Practice" subtitle="Book a one-hour practice session using a skill already unlocked by this character." action={<MobileStatusBadge tone={restrictions.data?.canPractice === false ? "warning" : restrictions.data?.canPractice === true && profileReady && !restrictions.isError && !restrictions.isFetching ? "success" : "neutral"}>{profileReady && !restrictions.isError && !restrictions.isFetching ? restrictions.data?.sessionsRemaining ?? "—" : "—"} left</MobileStatusBadge>}>
        {!profileReady ? <p className="text-sm text-muted-foreground">{profileId ? "Loading active character…" : "Choose an active character to book practice."}</p> : restrictions.isLoading ? <p className="text-sm text-muted-foreground">Checking availability…</p> : restrictions.isError ? <MobileErrorState message="Practice availability could not be checked." onRetry={() => restrictions.refetch()} /> : skillOptions.length === 0 ? <p className="text-sm text-muted-foreground">No unlocked skills are currently available for practice.</p> : <div className="space-y-3">
          {restrictions.data?.canPractice === false && <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">{restrictions.data.reason}</p>}
          {lastSkillAvailable && <Button type="button" variant="outline" className="min-h-11 w-full whitespace-normal" disabled={busy} onClick={() => setSkillSlug(savedSkill)}>Use last practice: {humanise(savedSkill)}</Button>}
          <label className="block text-sm font-medium">Skill
            <select disabled={busy} value={selectedSkill?.slug ?? ""} onChange={(event) => setSkillSlug(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3">
              {skillOptions.map((skill) => <option key={skill.slug} value={skill.slug}>{humanise(skill.slug)} · level {skill.level}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Quick practice times">
            <Button type="button" variant="outline" className="min-h-11 whitespace-normal" disabled={busy} onClick={() => setWhen(toLocalInputValue(nextWholeHour()))}>Next hour</Button>
            <Button type="button" variant="outline" className="min-h-11 whitespace-normal" disabled={busy} onClick={() => setWhen(toLocalInputValue(tomorrowMorning()))}>Tomorrow, 9 am</Button>
          </div>
          <p className="text-xs text-muted-foreground">Times are in your device’s local timezone. Choose a time, then confirm your booking.</p>
          <label className="block text-sm font-medium">Start time
            <Input disabled={busy} type="datetime-local" value={when} min={toLocalInputValue(new Date())} onChange={(event) => setWhen(event.target.value)} className="mt-1 min-h-11" />
          </label>
          <Button className="min-h-11 w-full" disabled={!canBookPractice} onClick={bookPractice}>
            <Zap className="mr-2 h-4 w-4" />{practice.isPending ? "Booking…" : "Book practice"}
          </Button>
        </div>}
      </MobileSectionCard>}

      <MobileSectionCard title="Recovery time" subtitle="Block recovery time in the same schedule used by desktop. Booking does not immediately restore vitals.">
        <div className="space-y-3">
          {recoveryOnly && <div className="grid grid-cols-2 gap-2" role="group" aria-label="Quick recovery times">
            <Button type="button" variant="outline" className="min-h-11 whitespace-normal" disabled={busy} onClick={() => setWhen(toLocalInputValue(nextWholeHour()))}>Next hour</Button>
            <Button type="button" variant="outline" className="min-h-11 whitespace-normal" disabled={busy} onClick={() => setWhen(toLocalInputValue(tomorrowMorning()))}>Tomorrow, 9 am</Button>
          </div>}
          {recoveryOnly && !profileReady && <p className="text-sm text-muted-foreground">Waiting for the active character to load.</p>}
          <label className="block text-sm font-medium">Start time
            <Input disabled={busy} type="datetime-local" value={when} min={toLocalInputValue(new Date())} onChange={(event) => setWhen(event.target.value)} className="mt-1 min-h-11" />
          </label>
          <label className="block text-sm font-medium">Duration
            <select disabled={busy} value={durationHours} onChange={(event) => setDurationHours(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border bg-background px-3">
              <option value="1">1 hour</option>
              <option value="2">2 hours</option>
              <option value="4">4 hours</option>
            </select>
          </label>
          <Button variant="outline" className="min-h-11 w-full" disabled={!online || bookingUnconfirmed || !profileReady || !recoveryWindow || !futureTime || busy} onClick={bookRecovery}>
            <HeartPulse className="mr-2 h-4 w-4" />{bookingRecovery ? "Booking…" : "Book recovery time"}
          </Button>
        </div>
      </MobileSectionCard>

      <MobileSectionCard title="Schedule" subtitle="Successful bookings immediately appear on the mobile schedule.">
        <MobileEntityCard title="View My Schedule" subtitle="Return to today's booked activities." icon={<CalendarDays className="h-5 w-5" />} onPress={() => navigate("/mobile")} />
      </MobileSectionCard>
    </MobilePageShell>
  );
}

export default MobileBook;
