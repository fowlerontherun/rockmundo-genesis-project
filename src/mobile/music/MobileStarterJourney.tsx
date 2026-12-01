import type { FirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";
import { MobileSectionCard, MobileStatusBadge } from "../components/MobilePrimitives";
import type { MobileRecordingSession } from "./musicProgress";

type JourneyStep = { label: string; status: string; tone: "neutral" | "success" | "info" | "warning" };

export function getStarterJourney(rewards: FirstSongStarterRewards, profileId: string, recordings: MobileRecordingSession[]) {
  const booking = rewards.bookingId
    ? recordings.find(row => row.id === rewards.bookingId && row.profile_id === profileId && !row.band_id)
    : undefined;
  const written = Boolean(rewards.writingComplete && rewards.songId);
  const rehearsed = rewards.rehearsalPercent === 100;
  const spent = Boolean(rewards.passUsed);
  const finished = spent && booking?.status === "completed";
  const failed = spent && (booking?.status === "failed" || booking?.status === "cancelled");
  const steps: JourneyStep[] = [
    { label: "Write your song", status: written ? "Saved" : rewards.writingComplete ? "Ready to save" : "Writing", tone: written ? "success" : "info" },
    { label: "Backstage Energy Drink", status: rehearsed ? "100% rehearsed" : rewards.drinkAvailable ? "Ready to use" : "Not available", tone: rehearsed ? "success" : rewards.drinkAvailable ? "info" : "neutral" },
    { label: "Starter Studio Pass", status: spent ? "Used" : rewards.passAvailable ? "Free recording ready" : "Not available", tone: spent ? "success" : rewards.passAvailable ? "info" : "neutral" },
    { label: "First recording", status: finished ? "Completed" : failed ? booking!.status === "failed" ? "Failed" : "Cancelled" : spent ? booking?.status === "in_progress" ? "In progress" : booking?.status === "scheduled" ? "Scheduled" : "Check studio" : "Not booked", tone: finished ? "success" : failed ? "warning" : spent ? "info" : "neutral" },
  ];
  let next: string;
  if (finished) next = "Your first recording is complete! Prepare your release in the desktop game.";
  else if (failed) next = "Your starter pass was used. Check the recording in the desktop game; cancelling does not return the pass.";
  else if (spent) next = booking?.status === "scheduled" || booking?.status === "in_progress"
    ? "Follow your scheduled recording here. You do not need to book again."
    : "Your pass has been used. Check the desktop recording studio for its latest status.";
  else if (rewards.passAvailable) next = "Book your free four-hour recording in the desktop game.";
  else if (rewards.drinkAvailable) next = "Use your Backstage Energy Drink in the desktop game.";
  else if (rewards.writingComplete && !written) next = "Finish saving your first song in the desktop songwriting editor.";
  else if (written) next = "Check the desktop songwriting or recording studio for your remaining reward options.";
  else next = "Finish your beginner writing session in the desktop game.";
  return { steps, next };
}

export function MobileStarterJourney({ rewards, profileId, recordings }: {
  rewards: FirstSongStarterRewards;
  profileId: string;
  recordings: MobileRecordingSession[];
}) {
  if (!rewards.eligible) return null;
  const { steps, next } = getStarterJourney(rewards, profileId, recordings);
  return <MobileSectionCard title="Your first record" subtitle={rewards.songTitle ?? "Track your beginner song journey"}>
    <ol className="space-y-2" aria-label="First record milestones">
      {steps.map(step => <li key={step.label} className="flex items-center justify-between gap-2 rounded-lg border p-2">
        <span className="text-sm font-medium">{step.label}</span>
        <MobileStatusBadge tone={step.tone}>{step.status}</MobileStatusBadge>
      </li>)}
    </ol>
    <p className="mt-3 text-sm font-medium">{next}</p>
    <p className="mt-1 text-xs text-muted-foreground">Status only · Songwriting, reward redemption and studio bookings are managed in the desktop game.</p>
  </MobileSectionCard>;
}
