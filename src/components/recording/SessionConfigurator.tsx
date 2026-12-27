import { StarterRewardsError } from "@/components/recording/StarterRewardsError";
import { useState, useEffect } from "react";
import { RecordingArrangementPlanner } from "@/features/stagecraft/RecordingArrangementPlanner";
import { useFirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Clock,
  DollarSign,
  TrendingUp,
  Music2,
  Users,
  Wallet,
  AlertCircle,
  CalendarIcon,
  Sparkles,
} from "lucide-react";
import { BandAvailabilityConflictDialog } from "@/components/band/BandAvailabilityConflictDialog";
import {
  isBandUnavailableError,
  type ConflictInfo,
} from "@/utils/bandActivityScheduling";
import { calculateRecordingQuality, ORCHESTRA_OPTIONS, type RecordingProducer } from "@/hooks/useRecordingData";
import { useCreateRecordingSession, type CreateRecordingSessionInput } from "@/hooks/useRecordingDataAtomic";
import { calculateIndependentPenalty } from "./RecordingTypeSelector";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RehearsalWarningDialog } from "./RehearsalWarningDialog";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { format } from "date-fns";
import { STUDIO_SLOTS, getSlotTimeRange } from "@/utils/facilitySlots";
import { useStudioAvailability } from "@/hooks/useStudioAvailability";
import { isSlotInPast } from "@/utils/timeSlotValidation";
import {
  getErrorMessage,
  validateFutureOrTodayDate,
  validateRequired,
} from "@/utils/formValidation";
import { cn } from "@/lib/utils";
import {
  calculateRecordingSkillBonus,
  type RecordingSkillBonus,
} from "@/utils/skillRecordingBonus";
import type { SkillProgressEntry } from "@/utils/skillGearPerformance";
import { resolveActiveBandMembership } from "@/utils/activeBandMembership";
import { useCancelRecordingSession } from "@/hooks/useCancelRecordingSession";
import {
  RecordingBookingConfirmation,
  type RecordingBookingSummary,
} from "./RecordingBookingConfirmation";

interface SessionConfiguratorProps {
  userId: string;
  profileId?: string | null;
  bandId?: string | null;
  studio: any;
  song: any;
  producer: RecordingProducer;
  recordingType: "demo" | "professional";
  recordingVersion?: "standard" | "remix" | "acoustic";
  onComplete: () => void;
  starterOnly?: boolean;
}

export const SessionConfigurator = ({
  userId,
  profileId,
  bandId,
  studio,
  song,
  producer,
  recordingType,
  recordingVersion,
  onComplete,
  starterOnly = false,
}: SessionConfiguratorProps) => {
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [orchestraSize, setOrchestraSize] = useState<
    "chamber" | "small" | "full" | null
  >(null);
  const [bandBalance, setBandBalance] = useState<number>(0);
  const [personalCash, setPersonalCash] = useState<number>(0);
  const [paymentSource, setPaymentSource] = useState<"band" | "personal">("band");
  const [bandName, setBandName] = useState<string>("");
  const [rehearsalData, setRehearsalData] = useState<{
    minutes: number;
    stage: "unrehearsed" | "tight" | "perfect";
    penalty: number;
  } | null>(null);
  const [showRehearsalWarning, setShowRehearsalWarning] = useState(false);
  const [skillBonus, setSkillBonus] = useState<RecordingSkillBonus>({
    multiplier: 1.0,
    totalBonusPercent: 0,
    breakdown: {
      mixing: 0,
      daw: 0,
      production: 0,
      vocalProduction: 0,
      theory: 0,
    },
  });
  const [isLabelSigned, setIsLabelSigned] = useState(false);
  const [playerFame, setPlayerFame] = useState(0);
  const [playerLevel, setPlayerLevel] = useState(1);
  const [formError, setFormError] = useState("");
  const createSession = useCreateRecordingSession();
  const { rewards, redeemDrink } = useFirstSongStarterRewards(profileId);
  const [useStarterPass, setUseStarterPass] = useState(starterOnly);
  const [fallbackBandId, setFallbackBandId] = useState<string | null>(null);
  const [bandLeaderId, setBandLeaderId] = useState<string | null>(null);
  const [conflictState, setConflictState] = useState<{
    conflicts: ConflictInfo[];
    retry: (skipProfileIds: string[]) => Promise<void>;
  } | null>(null);
  const [bookingSummary, setBookingSummary] =
    useState<RecordingBookingSummary | null>(null);
  // Re-use the EXACT request/idempotency identity after any post-commit failure.
  const [repairBookingInput, setRepairBookingInput] = useState<CreateRecordingSessionInput | null>(null);
  const cancelSession = useCancelRecordingSession();

  // The parent page may fail to resolve the player's band (stricter filters or
  // legacy rows). Resolve it here as a fallback so the payer choice always shows.
  useEffect(() => {
    let cancelled = false;
    const resolveBand = async () => {
      if (starterOnly || bandId || (!profileId && !userId)) {
        setFallbackBandId(null);
        return;
      }
      const match = await resolveActiveBandMembership(profileId, userId);
      if (!cancelled) setFallbackBandId(match?.band_id ?? null);
    };
    resolveBand();
    return () => {
      cancelled = true;
    };
  }, [bandId, profileId, userId, starterOnly]);

  const effectiveBandId = starterOnly ? null : bandId || fallbackBandId;

  // Fetch slot availability
  const { data: slotAvailability, isLoading: loadingSlots, isError: slotsError, refetch: retrySlots } =
    useStudioAvailability(studio.id, selectedDate, effectiveBandId, true);

  // Duration depends on recording type
  const durationHours = recordingType === "demo" ? 4 : 8;

  // Fetch band balance, personal cash, label status, and rehearsal data
  useEffect(() => {
    const fetchData = async () => {
      if (effectiveBandId) {
        const { data: band } = await supabase
          .from("bands")
          .select("band_balance, name, leader_id")
          .eq("id", effectiveBandId)
          .single();

        setBandBalance(band?.band_balance || 0);
        setBandName(band?.name || "Unknown Band");
        setBandLeaderId(((band as any)?.leader_id as string | null) ?? null);

        const { data: familiarity } = await supabase
          .from("band_song_familiarity")
          .select("familiarity_minutes, rehearsal_stage")
          .eq("band_id", effectiveBandId)
          .eq("song_id", song.id)
          .single();

        if (familiarity) {
          const minutes = familiarity.familiarity_minutes || 0;
          const stage = familiarity.rehearsal_stage as
            | "unrehearsed"
            | "tight"
            | "perfect";
          const penalty =
            stage === "unrehearsed" ? -20 : stage === "perfect" ? 10 : 0;
          setRehearsalData({ minutes, stage, penalty });
        } else {
          setRehearsalData({ minutes: 0, stage: "unrehearsed", penalty: -20 });
        }

        // Check label contract
        const { data: contract } = await supabase
          .from("artist_label_contracts")
          .select("id")
          .eq("band_id", effectiveBandId)
          .eq("status", "active")
          .limit(1)
          .maybeSingle();

        setIsLabelSigned(!!contract);
      }

      const { data: profile } = profileId
        ? await supabase
            .from("profiles")
            .select("cash, id, fame, level")
            .eq("id", profileId)
            .maybeSingle()
        : await supabase
            .from("profiles")
            .select("cash, id, fame, level")
            .eq("user_id", userId)
            .eq("is_active", true)
            .is("died_at", null)
            .maybeSingle();

      setPersonalCash(profile?.cash || 0);
      setPlayerFame(profile?.fame || 0);
      setPlayerLevel(profile?.level || 1);

      // Fetch player skill progress for recording bonus
      if (profile?.id) {
        const { data: skillData } = await supabase
          .from("skill_progress")
          .select("skill_slug, current_level")
          .eq("profile_id", profile.id);

        const bonus = calculateRecordingSkillBonus(
          (skillData || []) as SkillProgressEntry[],
        );
        setSkillBonus(bonus);
      }
    };
    fetchData();
  }, [effectiveBandId, userId, profileId, song.id]);

  const orchestraOption = orchestraSize
    ? ORCHESTRA_OPTIONS.find((o) => o.size === orchestraSize)
    : undefined;

  const studioQualityRating = Number(studio?.quality_rating ?? 0);
  const studioHourlyRate = Number(studio?.hourly_rate ?? 0);
  const songQualityScore = Number(song?.quality_score ?? 0);
  const producerQualityBonus = Number((producer as any)?.quality_bonus ?? 0);
  const producerCostPerHour = Number((producer as any)?.cost_per_hour ?? 0);

  const firstSongRewards = !rewards.isError && rewards.data?.songId === song.id ? rewards.data : undefined;
  const starterRehearsed = !effectiveBandId && firstSongRewards?.rehearsalPercent === 100;
  const starterPassEligible = Boolean(!effectiveBandId && firstSongRewards?.passAvailable &&
    recordingType === "demo" && (!recordingVersion || recordingVersion === "standard") &&
    producer.id === "self-produce" && !orchestraSize && !studio.company_id &&
    !studio.is_company_owned && Number(studio.minimum_booking_hours ?? 4) <= 4);
  const starterRequested = starterOnly || useStarterPass;
  const usingStarterPass = starterRequested && starterPassEligible;
  const rehearsalBonus = starterRehearsed ? 10 : effectiveBandId && rehearsalData ? rehearsalData.penalty : 0;

  // Recording type multipliers
  const isDemo = recordingType === "demo";
  const demoQualityMultiplier = isDemo ? 0.85 : 1.0;
  const demoCap = isDemo ? Math.round(studioQualityRating * 8) : Infinity;
  const independentPenalty =
    !isDemo && !isLabelSigned
      ? calculateIndependentPenalty(playerFame, playerLevel)
      : 0;
  const labelBonus = !isDemo && isLabelSigned ? 15 : 0;
  const typeMultiplier =
    demoQualityMultiplier *
    (1 - independentPenalty / 100) *
    (1 + labelBonus / 100);

  const { finalQuality: rawQuality, breakdown } = calculateRecordingQuality(
    songQualityScore,
    studioQualityRating,
    producerQualityBonus,
    durationHours,
    orchestraOption?.bonus,
    rehearsalBonus,
    skillBonus.totalBonusPercent,
  );

  // Apply type multiplier and demo cap. Professional recordings never drop a
  // song below its written quality; demos are capped by studio quality.
  const typedQuality = Math.round(rawQuality * typeMultiplier);
  const finalQuality = isDemo
    ? Math.min(typedQuality, demoCap, 1000)
    : Math.min(Math.max(typedQuality, songQualityScore), 1000);

  // Cost: professional = 2.5x studio rate, label-owned = free
  const isLabelOwnedStudio = !!(studio as any)?.isLabelOwned;
  const costMultiplier = isDemo ? 1 : 2.5;
  const studioCost = usingStarterPass || isLabelOwnedStudio
    ? 0
    : studioHourlyRate * durationHours * costMultiplier;
  const producerCost = producerCostPerHour * durationHours;
  const orchestraCost = orchestraOption?.cost || 0;
  const totalCost = studioCost + producerCost + orchestraCost;

  const qualityImprovement = finalQuality - songQualityScore;
  const qualityImprovementPercent = Math.round(
    (qualityImprovement / (songQualityScore || 1)) * 100,
  );

  const payer: "band" | "personal" = effectiveBandId ? paymentSource : "personal";
  const availableBalance = payer === "band" ? bandBalance : personalCash;
  const canAfford = !(starterRequested && !starterPassEligible) && (usingStarterPass || availableBalance >= totalCost);
  const balanceShortfall = totalCost - availableBalance;

  const validateRecordingForm = () => {
    const dateCheck = validateFutureOrTodayDate(selectedDate);
    if (!dateCheck.valid)
      return dateCheck.message ?? "Choose a valid recording date.";

    const slotCheck = validateRequired(selectedSlotId, "Time slot");
    if (!slotCheck.valid) return slotCheck.message ?? "Choose a time slot.";

    if (loadingSlots || slotsError || !slotAvailability) return "Studio availability could not be verified. Please retry.";
    const slot = STUDIO_SLOTS.find((s) => s.id === selectedSlotId);
    if (!slot || isSlotInPast(slot, selectedDate) ||
        !slotAvailability.some(s => s.slot.id === selectedSlotId && s.isAvailable)) {
      return "Choose an available future time slot.";
    }

    if (starterRequested && !starterPassEligible) return starterOnly ? "Your free pass is no longer available for this booking. No cash will be charged." : "This configuration is not eligible for the starter pass. Change the options or uncheck the pass to pay normally.";
    if (!canAfford) {
      return "You do not have enough funds for this recording session.";
    }

    return "";
  };

  const handleStartRecording = () => {
    if (createSession.isPending) return;
    const validationMessage = validateRecordingForm();
    setFormError(validationMessage);
    if (validationMessage) return;

    if (effectiveBandId && rehearsalData) {
      setShowRehearsalWarning(true);
    } else {
      proceedWithRecording();
    }
  };

  const proceedWithRecording = async (skipProfileIds: string[] = []) => {
    // The shortcut is fail-closed, including after a reward refresh or retry.
    if (starterRequested && !usingStarterPass) { setFormError("Free pass unavailable. No cash will be charged."); return; }
    const normalizedSkipProfileIds = Array.isArray(skipProfileIds)
      ? skipProfileIds
      : [];
    setShowRehearsalWarning(false);

    const slot = STUDIO_SLOTS.find((s) => s.id === selectedSlotId);
    if (!slot) {
      return;
    }
    const { start } = getSlotTimeRange(slot, selectedDate);
    // The booking authority requires the window length to match the selected
    // recording duration (demo 4h, professional 8h), not the 4-hour slot block.
    const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);


    try {
      const request: CreateRecordingSessionInput = {
        user_id: userId,
        profile_id: profileId || null,
        band_id: effectiveBandId || null,
        studio_id: studio.id,
        producer_id: producer.id,
        song_id: song.id,
        duration_hours: durationHours,
        orchestra_size: orchestraSize || undefined,
        recording_version: recordingVersion,
        recording_type: recordingType,
        rehearsal_bonus: rehearsalBonus,
        scheduled_start: start.toISOString(),
        scheduled_end: end.toISOString(),
        payment_source: payer,
        use_starter_pass: usingStarterPass,
        skip_profile_ids: normalizedSkipProfileIds,
      };
      const session = await createSession.mutateAsync(request);
      // The booking is already paid even if its follow-up diary rows failed.
      setRepairBookingInput(session.projectionPending
        ? { ...request, booked_profile_ids: session.bookedProfileIds }
        : null);
      setConflictState(null);
      setBookingSummary({
        sessionId: (session as any)?.id ?? "",
        studioName: studio?.name ?? "Recording Studio",
        songTitle: song?.title ?? "Your song",
        producerName: (producer as any)?.name ?? null,
        recordingType,
        durationHours,
        scheduledStart: start.toISOString(),
        scheduledEnd: end.toISOString(),
        totalCost: session.confirmedTotalCost,
        payer,
        payerName: payer === "band" ? bandName : null,
        starterPassUsed: usingStarterPass,
        projectionPending: session.projectionPending,
      });
    } catch (error: unknown) {
      if (isBandUnavailableError(error)) {
        setConflictState({
          conflicts: error.conflicts,
          retry: async (skipIds) => {
            await proceedWithRecording(skipIds);
          },
        });
        return;
      }
      setFormError(
        getErrorMessage(
          error,
          "Unable to book the recording session right now.",
        ),
      );
    }
  };

  const handleRepairBookedSession = async () => {
    if (!repairBookingInput || !bookingSummary?.sessionId || createSession.isPending) return;
    try {
      // confirm_recording_session_atomic is idempotent on the same request;
      // never synthesize a new start time, session or payment reference.
      const repaired = await createSession.mutateAsync({ ...repairBookingInput, repairOnly: true });
      if (repaired.id !== bookingSummary.sessionId) {
        throw new Error("Booking repair returned a different session; no new booking was requested.");
      }
      setBookingSummary((previous) => previous
        ? { ...previous, projectionPending: repaired.projectionPending }
        : previous);
      if (!repaired.projectionPending) setRepairBookingInput(null);
    } catch (error) {
      // The existing booking remains confirmed. Do not close the receipt.
      setFormError(getErrorMessage(error, "Could not repair booking details. Your paid session remains confirmed."));
    }
  };

  const canBook = Boolean(selectedSlotId && canAfford && !loadingSlots && !slotsError &&
    slotAvailability?.some(s => s.slot.id === selectedSlotId && s.isAvailable));

  const handleCancelBookedSession = async (mode: "cancel" | "reschedule") => {
    if (!bookingSummary?.sessionId) {
      setBookingSummary(null);
      if (mode === "cancel") onComplete();
      return;
    }
    if (bookingSummary.starterPassUsed && (mode === "reschedule" || !window.confirm("Cancel this free recording? Your one-use Starter Studio Pass will not be returned."))) return;
    try {
      await cancelSession.mutateAsync({
        sessionId: bookingSummary.sessionId,
        reason: mode === "reschedule" ? "rescheduled_by_player" : "cancelled_by_player",
      });
      setBookingSummary(null);
      setRepairBookingInput(null);
      if (mode === "reschedule") {
        setSelectedSlotId("");
        setFormError("");
      } else {
        onComplete();
      }
    } catch {
      // The mutation surfaces its own error toast; keep the dialog open.
    }
  };

  return (
    <div className="space-y-6">
      <RecordingBookingConfirmation
        open={!!bookingSummary}
        summary={bookingSummary}
        isCancelling={cancelSession.isPending}
        isRepairing={createSession.isPending}
        onRepair={() => void handleRepairBookedSession()}
        onClose={() => {
          setBookingSummary(null);
          onComplete();
        }}
        onCancelSession={() => void handleCancelBookedSession("cancel")}
        onReschedule={() => void handleCancelBookedSession("reschedule")}
      />
      {conflictState && (
        <BandAvailabilityConflictDialog
          open
          onOpenChange={(open) => {
            if (!open) setConflictState(null);
          }}
          activityLabel={`this recording session at ${studio.name}`}
          conflicts={conflictState.conflicts}
          currentProfileId={profileId}
          canOverride={!!profileId && bandLeaderId === profileId}
          isSubmitting={createSession.isPending}
          onProceedWithout={(skipIds) => {
            const retry = conflictState.retry;
            setConflictState(null);
            void retry(skipIds);
          }}
        />
      )}
      {/* Date Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5 text-primary" />
            Recording Date
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className="w-full justify-start text-left"
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {format(selectedDate, "PPP")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) => {
                  if (date) {
                    setSelectedDate(date);
                    setSelectedSlotId("");
                  }
                }}
                disabled={(date) =>
                  date < new Date(new Date().setHours(0, 0, 0, 0))
                }
                className="pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
        </CardContent>
      </Card>

      {/* Time Slot Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            Time Slot ({durationHours} hours)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingSlots ? (
            <div className="text-center py-4 text-muted-foreground">
              Loading availability...
            </div>
          ) : slotsError || !slotAvailability ? (
            <div role="alert" className="rounded border border-destructive/40 p-3 text-sm">
              Unable to verify studio availability. Booking is disabled.
              <Button type="button" size="sm" variant="outline" className="ml-2" onClick={() => void retrySlots()}>Retry</Button>
            </div>
          ) : (
            <RadioGroup
              value={selectedSlotId}
              onValueChange={(value) => {
                setSelectedSlotId(value);
                setFormError("");
              }}
              aria-invalid={!!formError && !selectedSlotId}
            >
              <div className="grid grid-cols-2 gap-2">
                {STUDIO_SLOTS.map((slot) => {
                  const slotData = slotAvailability?.find(
                    (s) => s.slot.id === slot.id,
                  );
                  const isBooked = slotData?.isBooked || false;
                  const isPast = isSlotInPast(slot, selectedDate);
                  const canSelect = Boolean(slotData) && !isBooked && !isPast;

                  return (
                    <div
                      key={slot.id}
                      className={cn(
                        "flex items-center space-x-2 rounded-lg border p-3 transition-colors",
                        selectedSlotId === slot.id &&
                          "border-primary bg-primary/5",
                        isPast && "opacity-50 cursor-not-allowed",
                        isBooked && "bg-destructive/10 border-destructive/30",
                        canSelect && "cursor-pointer hover:bg-accent/50",
                      )}
                      onClick={() => canSelect && setSelectedSlotId(slot.id)}
                    >
                      <RadioGroupItem value={slot.id} disabled={!canSelect} />
                      <div className="flex-1">
                        <Label className="font-semibold">{slot.name}</Label>
                        <div className="text-xs text-muted-foreground">
                          {slot.startTime} - {slot.endTime}
                        </div>
                        <div className="mt-1">
                          {isBooked && (
                            <Badge variant="destructive" className="text-xs">
                              Booked
                            </Badge>
                          )}
                          {isPast && !isBooked && (
                            <Badge variant="secondary" className="text-xs">
                              Passed
                            </Badge>
                          )}
                          {canSelect && (
                            <Badge
                              variant="outline"
                              className="text-xs bg-green-500/10 text-green-700 border-green-500/30"
                            >
                              Available
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </RadioGroup>
          )}
        </CardContent>
      </Card>

      {!starterOnly && profileId && <RecordingArrangementPlanner profileId={profileId} bandId={effectiveBandId || null} song={song} version={recordingVersion} />}

      {/* Orchestra */}
      {!starterOnly && <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Orchestra (Optional)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {ORCHESTRA_OPTIONS.map((opt) => (
            <div
              key={opt.size}
              className="flex items-start space-x-2 p-3 rounded-lg border hover:bg-accent/50"
            >
              <Checkbox
                id={`orch-${opt.size}`}
                checked={orchestraSize === opt.size}
                onCheckedChange={(checked) =>
                  setOrchestraSize(checked ? opt.size : null)
                }
              />
              <Label
                htmlFor={`orch-${opt.size}`}
                className="flex-1 cursor-pointer"
              >
                <div className="font-semibold capitalize">
                  {opt.size} Orchestra ({opt.musicians} musicians)
                </div>
                <div className="text-sm text-muted-foreground">
                  +{opt.bonus}% quality • ${opt.cost.toLocaleString()}
                </div>
              </Label>
            </div>
          ))}
        </CardContent>
      </Card>}

      {/* Cost Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            Cost Breakdown
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {rewards.isError && !effectiveBandId && <StarterRewardsError rewards={rewards} />}
          {firstSongRewards?.eligible && !effectiveBandId && (
            <div className="rounded-md border p-3 space-y-2">
              <div className="font-semibold">First-song starter rewards</div>
              {firstSongRewards.drinkAvailable && (
                <Button type="button" variant="outline" size="sm" disabled={redeemDrink.isPending}
                  onClick={() => redeemDrink.mutate(song.id)}>Use Backstage Energy Drink on {song.title}</Button>
              )}
              {redeemDrink.isError && <p role="alert" className="text-sm text-destructive">{redeemDrink.error.message}</p>}
              {starterRehearsed && <p className="text-sm">Rehearsal: 100% — ready to record.</p>}
              {firstSongRewards.passAvailable && <p className="text-xs text-muted-foreground">Free pass: choose a four-hour solo demo, standard version, self-produce, no orchestra, at a local public studio. A confirmed booking spends the pass even if cancelled.</p>}
              {!starterOnly && (starterPassEligible || useStarterPass) && (
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={useStarterPass} onCheckedChange={(checked) => setUseStarterPass(checked === true)} disabled={createSession.isPending} />
                  Use free Starter Studio Pass
                </label>
              )}
              {starterOnly && <p className="text-sm font-medium">Your Starter Studio Pass is selected. No paid fallback.</p>}
              {!starterOnly && useStarterPass && !starterPassEligible && <p role="alert" className="text-sm text-destructive">Change the options or uncheck the pass before booking.</p>}
              {firstSongRewards.passUsed && <p className="text-xs text-muted-foreground">Starter Studio Pass redeemed.</p>}
            </div>
          )}
          {!starterOnly && useStarterPass && !starterPassEligible && (!firstSongRewards?.eligible || effectiveBandId) && (
            <Button type="button" variant="outline" size="sm" onClick={() => setUseStarterPass(false)}>Remove starter pass selection</Button>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">
              Studio ({durationHours} hrs × ${studioHourlyRate.toLocaleString()}
              {!isDemo ? " × 2.5" : ""})
            </span>
            {usingStarterPass ? <span className="font-semibold text-green-600">FREE (Starter Pass)</span> : isLabelOwnedStudio ? (
              <div className="flex items-center gap-2">
                <span className="line-through text-muted-foreground text-xs">
                  $
                  {(
                    studioHourlyRate *
                    durationHours *
                    costMultiplier
                  ).toLocaleString()}
                </span>
                <span className="font-semibold text-green-600">
                  FREE (Label Studio)
                </span>
              </div>
            ) : (
              <span className="font-semibold">
                ${studioCost.toLocaleString()}
              </span>
            )}
          </div>
          {!isDemo && (
            <div className="text-xs text-muted-foreground">
              Professional rate: 2.5× standard
            </div>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">
              Producer ({durationHours} hrs × $
              {producerCostPerHour.toLocaleString()})
            </span>
            <span className="font-semibold">
              ${producerCost.toLocaleString()}
            </span>
          </div>
          {orchestraOption && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">
                Orchestra ({orchestraOption.size})
              </span>
              <span className="font-semibold">
                ${orchestraCost.toLocaleString()}
              </span>
            </div>
          )}
          <Separator />
          <div className="flex justify-between text-lg font-bold">
            <span>Total Cost</span>
            <span className="text-primary">${totalCost.toLocaleString()}</span>
          </div>
          {!starterOnly && <div className="space-y-2 pt-2 border-t">
            <Label className="text-sm">Who pays?</Label>
            <RadioGroup
              value={payer}
              onValueChange={(v) =>
                setPaymentSource(v as "band" | "personal")
              }
              className="space-y-2"
            >
                <label
                  htmlFor="pay-band"
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-md border p-3",
                    effectiveBandId
                      ? "cursor-pointer"
                      : "opacity-60 cursor-not-allowed",
                    payer === "band" && "border-primary bg-primary/5",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <RadioGroupItem
                      value="band"
                      id="pay-band"
                      disabled={!effectiveBandId}
                    />
                    <div>
                      <div className="text-sm font-medium flex items-center gap-2">
                        <Users className="h-4 w-4" /> Band funds
                        {effectiveBandId ? ` (${bandName})` : ""}
                        {effectiveBandId && (
                          <Badge variant="secondary" className="text-[10px]">
                            Default
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {effectiveBandId
                          ? "Charged to the band treasury"
                          : "No active band found for this character"}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-semibold ${!effectiveBandId ? "text-muted-foreground" : bandBalance >= totalCost ? "text-green-600" : "text-red-600"}`}
                  >
                    {effectiveBandId
                      ? `$${bandBalance.toLocaleString()}`
                      : "—"}
                  </span>
                </label>
                <label
                  htmlFor="pay-personal"
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-md border p-3 cursor-pointer",
                    payer === "personal" && "border-primary bg-primary/5",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="personal" id="pay-personal" />
                    <div>
                      <div className="text-sm font-medium flex items-center gap-2">
                        <Wallet className="h-4 w-4" /> Your personal funds
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {usingStarterPass ? "Covered by your Starter Studio Pass" : "Charged to your own cash"}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-semibold ${personalCash >= totalCost ? "text-green-600" : "text-red-600"}`}
                  >
                    ${personalCash.toLocaleString()}
                  </span>
                </label>
            </RadioGroup>
          </div>}
        </CardContent>
      </Card>

      {starterOnly && !starterPassEligible && !bookingSummary && <Alert variant="destructive"><AlertDescription>Free pass unavailable. Refresh your starter rewards or return to the studio list. You cannot make a paid booking here.</AlertDescription></Alert>}
      {!starterOnly && !canAfford && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <div className="font-semibold mb-1">
              Insufficient {payer === "band" ? "band" : "personal"} funds!
            </div>
            <div className="text-sm">
              Shortfall: ${balanceShortfall.toLocaleString()}
              {payer === "band" && personalCash >= totalCost
                ? " — switch to personal funds to cover this session."
                : ""}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      {/* Quality Preview */}
      <Card className="bg-primary/5 border-primary/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Estimated Quality
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm text-muted-foreground">Current</div>
              <div className="text-2xl font-bold">{songQualityScore}</div>
            </div>
            <Music2 className="h-8 w-8 text-muted-foreground" />
            <div className="text-right">
              <div className="text-sm text-muted-foreground">
                After Recording
              </div>
              <div className="text-2xl font-bold text-primary">
                {finalQuality}
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Improvement</span>
              <Badge variant="default">
                +{qualityImprovement} ({qualityImprovementPercent}%)
              </Badge>
            </div>
            <Progress
              value={Math.min(100, qualityImprovementPercent)}
              className="h-2"
            />
          </div>
          {/* Type-specific modifiers */}
          <div className="space-y-1 border-t pt-3">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Recording Type</span>
              <Badge
                variant={isDemo ? "secondary" : "default"}
                className="text-xs"
              >
                {isDemo ? "Demo" : "Professional"}
              </Badge>
            </div>
            {isDemo && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Demo quality cap</span>
                <span className="text-orange-500 font-medium">
                  Max {demoCap}
                </span>
              </div>
            )}
            {isDemo && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Demo multiplier</span>
                <span className="text-orange-500 font-medium">0.7×</span>
              </div>
            )}
            {!isDemo && isLabelSigned && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Label bonus</span>
                <span className="text-green-600 font-medium">+15%</span>
              </div>
            )}
            {!isDemo && !isLabelSigned && independentPenalty > 0 && (
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">
                  Independent penalty
                </span>
                <span className="text-orange-500 font-medium">
                  -{independentPenalty}%
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <RehearsalWarningDialog
        open={showRehearsalWarning}
        onOpenChange={setShowRehearsalWarning}
        songTitle={song.title}
        rehearsalStage={rehearsalData?.stage || "unrehearsed"}
        familiarityMinutes={rehearsalData?.minutes || 0}
        qualityPenalty={rehearsalBonus}
        onConfirm={() => {
          void proceedWithRecording([]);
        }}
      />

      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" disabled>
          Cancel
        </Button>
        <Button
          onClick={handleStartRecording}
          disabled={createSession.isPending || !canBook}
          className="flex-1"
        >
          {createSession.isPending
            ? "Booking..."
            : starterRequested ? "Book Free Recording" : `Book Recording (${totalCost.toLocaleString()})`}
        </Button>
      </div>
    </div>
  );
};
