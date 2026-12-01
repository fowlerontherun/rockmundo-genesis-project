import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { evaluateGate } from "@/lib/api/wellnessActivities";
import type { ActivityType } from "./useScheduledActivities";
import { getDurationMinutes, validateBookingWindow } from "@/utils/activityBookingTime";
import { getActiveProfile } from "@/services/profileService";

// Map our ActivityType union → the wellness gate's activity_type vocabulary.
// `null` = intentionally bypass the gate (wellness/recovery actions themselves,
// or passive/admin entries that shouldn't be blocked). Every ActivityType must
// be listed explicitly so new values surface a TypeScript error rather than
// silently skipping the gate.
const WELLNESS_GATE_MAP: Record<ActivityType, string | null> = {
  gig: "gig",
  recording: "recording",
  rehearsal: "rehearsal",
  songwriting: "songwriting",
  busking: "busking",
  work: "work",
  travel: "travel",
  skill_practice: "training",
  open_mic: "open_mic",
  festival_performance: "festival_performance",
  major_event: "gig",
  pr_appearance: "pr_appearance",
  // Wellness / recovery & passive activities — never gated by wellness itself.
  health: null,
  university: null,
  reading: null,
  mentorship: null,
  youtube_video: null,
  film_production: null,
  festival_attendance: null,
  release_manufacturing: null,
  release_promo: null,
  teaching: null,
  jam_session: "jam",
  dj_set: null, // Server-created DJ slot; booking wellness gate runs in server eligibility.
  other: null,
};

/**
 * Throw if the active character is wellness-blocked from this activity type.
 * Deny when the gate cannot be verified; the server owns the final decision.
 */
export async function assertWellnessAllows(
  profileId: string,
  activityType: ActivityType,
): Promise<void> {
  // Use `in` so unknown values (e.g. cast from `any`) log a warning instead of
  // silently bypassing the gate.
  if (!(activityType in WELLNESS_GATE_MAP)) {
    throw new Error(`Unknown activity type "${activityType}" cannot bypass wellness restrictions.`);
  }
  const gateType = WELLNESS_GATE_MAP[activityType];
  if (gateType === null) return;
  let res: { allowed: boolean; reason: string | null; suggestion_slug: string | null };
  try {
    res = await evaluateGate(profileId, gateType);
  } catch (e) {
    console.error("[assertWellnessAllows] gate RPC failed:", e);
    throw new Error("Unable to verify wellness eligibility. Please retry.");
  }
  if (!res.allowed) {
    const hint = res.suggestion_slug
      ? ` Try: ${res.suggestion_slug.replace(/_/g, " ")}.`
      : " Visit /wellness to recover.";
    throw new Error(`${res.reason ?? "Your wellness blocks this activity."}${hint}`);
  }
}

export interface BookingParams {
  userId?: string;
  expectedProfileId?: string;
  bandId?: string;
  activityType: ActivityType;
  scheduledStart: Date;
  scheduledEnd: Date;
  title: string;
  description?: string;
  location?: string;
  metadata?: Record<string, any>;
  linkedGigId?: string;
  linkedRehearsalId?: string;
  linkedRecordingId?: string;
  linkedJobShiftId?: string;
  linkedOpenMicId?: string;
}

/**
 * Check if a time slot is available for booking
 */
export async function checkTimeSlotAvailable(
  userId: string,
  start: Date,
  end: Date,
  excludeId?: string
): Promise<{ available: boolean; conflictingActivity?: any }> {
  try {
    const { data: hasConflict, error: rpcError } = await (supabase as any).rpc('check_scheduling_conflict', {
      p_user_id: userId,
      p_start: start.toISOString(),
      p_end: end.toISOString(),
      p_exclude_id: excludeId || null,
    });

    // A failed authoritative check is not a conflict-free time slot.
    if (rpcError) throw new Error('Could not verify schedule availability: ' + rpcError.message);

    if (hasConflict) {
      // Get the conflicting activity details
      const { data: conflict, error: conflictError } = await (supabase as any)
        .from('player_scheduled_activities')
        .select('*')
        .eq('user_id', userId)
        .in('status', ['scheduled', 'in_progress'])
        .or(`and(scheduled_start.lte.${start.toISOString()},scheduled_end.gt.${start.toISOString()}),and(scheduled_start.lt.${end.toISOString()},scheduled_end.gte.${end.toISOString()}),and(scheduled_start.gte.${start.toISOString()},scheduled_end.lte.${end.toISOString()})`)
        .limit(1)
        .maybeSingle();
      if (conflictError) throw new Error('Unable to load scheduling conflict details: ' + conflictError.message);
      return { available: false, conflictingActivity: conflict };
    }

    return { available: true };
  } catch (error) {
    console.warn('Error checking time slot availability:', error);
    throw error instanceof Error ? error : new Error('Could not verify scheduling conflicts. Please retry.');
  }
}

/**
 * Create a scheduled activity entry
 */
export async function createScheduledActivity(params: BookingParams): Promise<string> {
  const bookingError = validateBookingWindow(params.scheduledStart, params.scheduledEnd);
  if (bookingError) {
    throw new Error(bookingError);
  }

  let userId = params.userId;
  
  if (!userId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');
    userId = user.id;
  }

  const profileData = await getActiveProfile(userId);
  const profileId = profileData?.id;
  if (!profileId) {
    throw new Error('Player profile not found. Please complete onboarding first.');
  }

  if (params.expectedProfileId && profileId !== params.expectedProfileId) {
    throw new Error('The active character changed. Reopen the booking form and try again.');
  }

  // Wellness gate: hard-block when the active character isn't fit for this activity.
  await assertWellnessAllows(profileId, params.activityType);

  // Check for conflicts
  const { available, conflictingActivity } = await checkTimeSlotAvailable(
    userId,
    params.scheduledStart,
    params.scheduledEnd
  );

  if (!available) {
    throw new Error(
      `Time slot conflict: You have "${conflictingActivity?.title}" scheduled at this time.`
    );
  }

  const { data: activity, error } = await (supabase as any)
    .from('player_scheduled_activities')
    .insert({
      user_id: userId,
      profile_id: profileId,
      activity_type: params.activityType,
      scheduled_start: params.scheduledStart.toISOString(),
      scheduled_end: params.scheduledEnd.toISOString(),
      
      title: params.title,
      description: params.description,
      location: params.location,
      metadata: {
        ...params.metadata,
        band_id: params.bandId,
        linked_open_mic_id: params.linkedOpenMicId,
      },
      linked_gig_id: params.linkedGigId,
      linked_rehearsal_id: params.linkedRehearsalId,
      linked_recording_id: params.linkedRecordingId,
      linked_job_shift_id: params.linkedJobShiftId,
    })
    .select()
    .single();

  if (error) throw error;

  toast({
    title: "Activity Scheduled",
    description: `${params.title} has been added to your schedule.`,
  });

  return activity.id;
}

/**
 * Check if user can start an activity now (no conflicts)
 */
export async function canStartActivityNow(userId: string): Promise<{ canStart: boolean; reason?: string }> {
  const profile = await getActiveProfile(userId);
  if (!profile) return { canStart: false, reason: "Select an active character first." };
  const now = new Date();
  // Only activities already underway block an immediate start; future bookings
  // require a duration-aware check when an end time is available.

  const { data: activeActivities, error: activityLookupError } = await (supabase as any)
    .from('player_scheduled_activities')
    .select('*')
    .eq('profile_id', profile.id)
    .in('status', ['scheduled', 'in_progress'])
    .lte('scheduled_start', now.toISOString())
    .gte('scheduled_end', now.toISOString())
    .limit(1);

  if (activityLookupError) return { canStart: false, reason: 'Unable to verify your schedule. Please try again.' };

  if (activeActivities && activeActivities.length > 0) {
    const activity = activeActivities[0];
    return {
      canStart: false,
      reason: `You have "${activity.title}" ${activity.status === 'in_progress' ? 'in progress' : 'scheduled'} until ${new Date(activity.scheduled_end).toLocaleTimeString()}`
    };
  }

  return { canStart: true };
}
