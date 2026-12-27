import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { billingPositions } from "../domain/festivalArtistProgramme";
import type { FestivalArtistOffer } from "../domain/festivalArtistProgramme";
import { ClipboardList, Search, Send, UserPlus } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  useFestivalArtistAction,
  useFestivalArtistCandidates,
  useFestivalEditionArtistAction,
} from "../application/useFestivalArtistWorkflows";
import type {
  ArtistIdentity,
  FestivalArtistApplication,
  FestivalArtistInvitation,
  FestivalArtistProgrammeResult,
} from "../domain/festivalArtistProgramme";
import type { FestivalArtistCandidate } from "../domain/festivalArtistWorkflows";
import { formatMinorMoney } from "../domain/festivalTicketPlan";
import { suggestedFestivalResponseDeadline, validateFestivalResponseDeadline } from "../domain/festivalResponseDeadline";
import { parseFestivalFee } from "../domain/festivalOwnerInputs";

const billingLabel = (value: string) => value.replaceAll("_", " ");
const invitedBilling = (message: string) => billingPositions.find((position) =>
  message.includes(`Proposed billing: ${billingLabel(position)}.`),
) ?? "support";

const identityKey = (identity: ArtistIdentity) => {
  if (identity.type === "solo") return `solo:${identity.artistProfileId}`;
  if (identity.type === "band") return `band:${identity.bandId}`;
  return `npc:${identity.npcArtistId}`;
};

const fallbackIdentityLabel = (identity: ArtistIdentity) => {
  if (identity.type === "band") return "Band";
  if (identity.type === "solo") return "Solo artist";
  return "NPC artist";
};

const preferredDate = (festivalDates: string[], requested: string[] = []) =>
  requested.find((date) => festivalDates.includes(date)) ?? festivalDates[0] ?? null;

const toDateTimeLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

const deadlineLabel = (value: string | null) =>
  value ? new Date(value).toLocaleString() : "No deadline";

const deadlineAwareStatus = (
  status: string,
  deadline: string | null,
  activeStatuses: string[],
) =>
  deadline &&
  activeStatuses.includes(status) &&
  new Date(deadline).getTime() <= Date.now()
    ? "expired"
    : status;

const offerVersionFromAction = (value: unknown) => {
  if (!value || typeof value !== "object") return null;
  const offer = (value as { offer?: unknown }).offer;
  if (!offer || typeof offer !== "object") return null;
  const record = offer as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id : null;
  const version = Number(record.offer_version ?? record.offerVersion ?? 1);
  return id && Number.isInteger(version) && version > 0 ? { id, version } : null;
};

const minorToMajorInput = (minor: number) => String(Math.max(0, minor) / 100);

const majorInputToMinor = (value: string, _fallbackMinor: number) => parseFestivalFee(value);

export function SimplifiedFestivalLineupManager(props: {
  festivalCompanyId: string;
  festivalEditionId: string;
  data: FestivalArtistProgrammeResult;
}) {
  return <EditionLineup key={JSON.stringify([props.festivalCompanyId, props.festivalEditionId])} {...props} />;
}

function EditionLineup({
  festivalCompanyId,
  festivalEditionId,
  data,
}: {
  festivalCompanyId: string;
  festivalEditionId: string;
  data: FestivalArtistProgrammeResult;
}) {
  const [search, setSearch] = useState("");
  const [feeInputs, setFeeInputs] = useState<Record<string, string>>({});
  const [billingInputs, setBillingInputs] = useState<Record<string, (typeof billingPositions)[number]>>({});
  const [responseDeadlineInput, setResponseDeadlineInput] = useState(() =>
    toDateTimeLocalInput(suggestedFestivalResponseDeadline(data.festivalDates)),
  );
  const previousDates = useRef(data.festivalDates.join("|"));
  useEffect(() => {
    const dates = data.festivalDates.join("|");
    if (previousDates.current === dates) return;
    previousDates.current = dates;
    setResponseDeadlineInput(toDateTimeLocalInput(suggestedFestivalResponseDeadline(data.festivalDates)));
  }, [data.festivalDates]);
  const queryClient = useQueryClient();
  // Keep a created draft available for retry when the separate send request fails.
  const pendingOfferBySource = useRef(new Map<string, { id: string; version: number; sendKey: string }>());
  const changeBilling = useMutation({
    mutationFn: async ({ bookingId, position }: { bookingId: string; position: (typeof billingPositions)[number] }) => {
      const { error } = await supabase.rpc("update_festival_booking_billing", { p_booking_id: bookingId, p_position: position });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["festival-artist-programme"] }),
        queryClient.invalidateQueries({ queryKey: ["news-festival-band-announcements"] }),
      ]);
      toast.success("Festival billing position updated");
    },
    onError: (error: Error) => toast.error(`Could not change billing: ${error.message}`),
  });
  const bandIds = [...new Set([...data.applications, ...data.invitations, ...data.offers, ...data.bookings]
    .filter((entry) => entry.identity.type === "band")
    .map((entry) => entry.identity.type === "band" ? entry.identity.bandId : ""))];
  const knownBands = useQuery({
    queryKey: ["festival-lineup-band-names", bandIds.slice().sort()],
    enabled: bandIds.length > 0,
    queryFn: async () => {
      const { data: rows, error } = await supabase.from("bands").select("id,name").in("id", bandIds);
      if (error) throw error;
      return new Map((rows ?? []).map((band) => [band.id, band.name]));
    },
  });
  const candidates = useFestivalArtistCandidates({
    festivalCompanyId,
    festivalEditionId,
    query: search,
  });
  const reviewApplication = useFestivalArtistAction("reviewApplication");
  const inviteArtist = useFestivalEditionArtistAction("sendInvitation");
  const createOffer = useFestivalEditionArtistAction("createOffer");
  const sendOffer = useFestivalEditionArtistAction("sendOffer");
  const counterOffer = useFestivalArtistAction("counterOffer");
  const withdrawInvitation = useFestivalEditionArtistAction("withdrawInvitation");
  const withdrawOffer = useFestivalEditionArtistAction("withdrawOffer");

  const rememberedCandidates = useRef(new Map<string, string>());
  useEffect(() => { rememberedCandidates.current.clear(); }, [festivalEditionId]);
  useEffect(() => { for (const candidate of candidates.data?.items ?? []) rememberedCandidates.current.set(identityKey(candidate.identity), candidate.displayName); }, [candidates.data?.items]);
  const candidateNames = useMemo(
    () =>
      new Map(
        (candidates.data?.items ?? []).map((candidate) => [
          identityKey(candidate.identity),
          candidate.displayName,
        ]),
      ),
    [candidates.data?.items],
  );

  const nameFor = (identity: ArtistIdentity) =>
    (identity.type === "band" ? knownBands.data?.get(identity.bandId) : undefined) ??
    candidateNames.get(identityKey(identity)) ??
    rememberedCandidates.current.get(identityKey(identity)) ??
    (bandLookupError && identity.type === "band" ? `Band ${identity.bandId.slice(0, 8)} (name unavailable)` : fallbackIdentityLabel(identity));

  const bandLookupError = knownBands.isError;
  const workflowError =
    reviewApplication.error ??
    inviteArtist.error ??
    createOffer.error ??
    sendOffer.error ??
    withdrawInvitation.error ??
    withdrawOffer.error;
  const validatedDeadline = validateFestivalResponseDeadline(responseDeadlineInput, data.festivalDates);
  const workflowPending =
    reviewApplication.isPending ||
    inviteArtist.isPending ||
    createOffer.isPending ||
    sendOffer.isPending ||
    withdrawInvitation.isPending ||
    withdrawOffer.isPending;

  const review = (
    application: FestivalArtistApplication,
    decision: "mark_under_review" | "shortlist" | "reject",
  ) => {
    reviewApplication.mutate({
      p_festival_company_id: festivalCompanyId,
      p_application_id: application.id,
      p_expected_version: application.version,
      p_decision: decision,
      p_internal_notes: null,
      p_idempotency_key: crypto.randomUUID(),
    });
  };

  const createAndSendOffer = async (input: {
    identity: ArtistIdentity;
    applicationId?: string;
    invitationId?: string;
    feeMinor: number;
    setMinutes: number;
    requestedDates?: string[];
    billingPosition?: (typeof billingPositions)[number];
  }) => {
    // Re-check against the clock on submission, not just the last React render.
    const submittedDeadline = validateFestivalResponseDeadline(responseDeadlineInput, data.festivalDates);
    if (!submittedDeadline) {
      toast.error("Choose a valid future response deadline before the festival starts.");
      return;
    }
    const sourceKey = JSON.stringify([festivalCompanyId, festivalEditionId, submittedDeadline, input.identity,
      input.applicationId ?? null, input.invitationId ?? null, input.feeMinor, input.setMinutes,
      input.requestedDates ?? [], input.billingPosition ?? "support"]);
    let draft = pendingOfferBySource.current.get(sourceKey);
    if (!draft) {
    const created = await createOffer.mutateAsync({
      festivalCompanyId,
      festivalEditionId,
      identity: input.identity,
      applicationId: input.applicationId ?? null,
      invitationId: input.invitationId ?? null,
      feeMinor: Math.max(0, input.feeMinor),
      setMinutes: Math.max(10, Math.min(240, input.setMinutes)),
      preferredDate: preferredDate(data.festivalDates, input.requestedDates),
      billingPosition: input.billingPosition ?? "support",
      responseDeadline: submittedDeadline,
      message: "Festival performance offer",
      idempotencyKey: crypto.randomUUID(),
    });
    const createdOffer = offerVersionFromAction(created);
    if (!createdOffer) throw new Error("festival_artist_offer_invalid");
    draft = { id: createdOffer.id, version: createdOffer.version, sendKey: crypto.randomUUID() };
    pendingOfferBySource.current.set(sourceKey, draft);
    }
    await sendOffer.mutateAsync({
      festivalCompanyId,
      festivalEditionId,
      offerId: draft.id,
      expectedVersion: draft.version,
      idempotencyKey: draft.sendKey,
    });
    pendingOfferBySource.current.delete(sourceKey);
  };

  const suggestedCandidateFee = (candidate: FestivalArtistCandidate) =>
    Math.max(
      0,
      Math.round(
        (candidate.estimatedFeeMinimumMinor + candidate.estimatedFeeMaximumMinor) /
          2,
      ),
    );

  const candidateFeeInput = (candidate: FestivalArtistCandidate) => {
    const key = identityKey(candidate.identity);
    return feeInputs[key] ?? minorToMajorInput(suggestedCandidateFee(candidate));
  };

  const invite = (candidate: FestivalArtistCandidate) => {
    const submittedDeadline = validateFestivalResponseDeadline(responseDeadlineInput, data.festivalDates);
    if (!submittedDeadline) {
      toast.error("Choose a valid future response deadline before the festival starts.");
      return;
    }
    const key = identityKey(candidate.identity);
    const suggestedFeeMinor = suggestedCandidateFee(candidate);
    const chosenFeeMinor = majorInputToMinor(
      feeInputs[key] ?? minorToMajorInput(suggestedFeeMinor),
      suggestedFeeMinor,
    );
    if (chosenFeeMinor === null) { toast.error("Enter the exact fee using at most two decimal places before sending an invitation."); return; }
    inviteArtist.mutate({
      festivalCompanyId,
      festivalEditionId,
      identity: candidate.identity,
      suggestedFeeMinor: chosenFeeMinor,
      suggestedSetMinutes: 60,
      suggestedDates: data.festivalDates[0] ? [data.festivalDates[0]] : [],
      responseDeadline: submittedDeadline,
      message: `We would like to invite you to perform at this year's Festival. Proposed billing: ${billingLabel(billingInputs[key] ?? "support")}.`,
      idempotencyKey: crypto.randomUUID(),
    });
  };

  const offerApplication = (application: FestivalArtistApplication) =>
    createAndSendOffer({
      identity: application.identity,
      applicationId: application.id,
      feeMinor:
        application.requestedFeeMinor ?? application.minimumFeeMinor ?? 0,
      setMinutes: Math.max(
        application.minimumSetMinutes,
        Math.min(application.maximumSetMinutes, 60),
      ),
      requestedDates: application.preferredDates,
      billingPosition: billingInputs[`application:${application.id}`] ?? "support",
    });

  const offerInvitation = async (invitation: FestivalArtistInvitation) => {
    if (deadlineAwareStatus(invitation.status, invitation.expiresAt, ["interested"]) !== "interested") {
      toast.error("This invitation has expired. Send a new invitation before making an offer.");
      return;
    }
    const key = `invitation:${invitation.id}`;
    const suggestedFeeMinor = invitation.suggestedFeeMinor ?? 0;
    const feeMinor = majorInputToMinor(feeInputs[key] ?? minorToMajorInput(suggestedFeeMinor), suggestedFeeMinor);
    if (feeMinor === null) { toast.error("Enter the exact fee using at most two decimal places before sending an offer."); return; }
    return createAndSendOffer({
      identity: invitation.identity,
      invitationId: invitation.id,
      feeMinor,
      setMinutes: invitation.suggestedSetMinutes ?? 60,
      requestedDates: invitation.suggestedDates,
      billingPosition: billingInputs[`invitation:${invitation.id}`] ?? invitedBilling(invitation.message),
    });
  };

  const resendOffer = (offer: FestivalArtistOffer) =>
    sendOffer.mutate({
      festivalCompanyId,
      festivalEditionId,
      offerId: offer.id,
      expectedVersion: offer.offerVersion,
      idempotencyKey: crypto.randomUUID(),
    });

  const withdrawInvite = (invitation: FestivalArtistInvitation) => {
    if (!data.canWrite || withdrawInvitation.isPending || !window.confirm(`Withdraw the festival invitation for ${nameFor(invitation.identity)}?`)) return;
    withdrawInvitation.mutate(
      {
        festivalCompanyId,
        festivalEditionId,
        invitationId: invitation.id,
        expectedVersion: invitation.version,
        idempotencyKey: crypto.randomUUID(),
      },
      {
        onSuccess: () => toast.success("Festival invitation withdrawn"),
        onError: (error: Error) =>
          toast.error(`Could not withdraw invitation: ${error.message}`),
      },
    );
  };

  const withdrawCurrentOffer = (offer: FestivalArtistOffer) =>
    withdrawOffer.mutate(
      {
        festivalCompanyId,
        festivalEditionId,
        offerId: offer.id,
        expectedVersion: offer.offerVersion,
        idempotencyKey: crypto.randomUUID(),
      },
      {
        onSuccess: () => toast.success("Festival offer withdrawn"),
        onError: (error: Error) =>
          toast.error(`Could not withdraw offer: ${error.message}`),
      },
    );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Invitation and offer deadline</CardTitle>
          <CardDescription>
            New invitations and performance offers expire at this date and time.
            You can also withdraw a pending invite or offer at any time.
          </CardDescription>
        </CardHeader>
        <CardContent className="max-w-sm space-y-1">
          <label
            htmlFor="festival-response-deadline"
            className="text-xs font-medium text-muted-foreground"
          >
            Response deadline
          </label>
          <Input
            id="festival-response-deadline"
            type="datetime-local"
            value={responseDeadlineInput}
            onChange={(event) => setResponseDeadlineInput(event.target.value)}
            aria-invalid={!validatedDeadline}
            aria-describedby="festival-response-deadline-hint"
          />
          <p id="festival-response-deadline-hint" role={!validatedDeadline ? "alert" : undefined} className="text-xs text-muted-foreground">
            {validatedDeadline
              ? "Response deadline valid. The server will verify it again before saving."
              : "Choose a future deadline before the festival begins. Invalid dates and expired festival editions cannot be invited or offered."}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" /> Applications
          </CardTitle>
          <CardDescription>
            Review bands and solo artists that applied. Shortlist the ones you
            like or send a simple performance offer straight away.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.applications.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No applications have been received for this annual Festival yet.
            </p>
          ) : (
            data.applications.map((application) => (
              <div
                key={application.id}
                className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{nameFor(application.identity)}</strong>
                    <Badge variant="outline" className="capitalize">
                      {application.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Fame {application.fameSnapshot} · requested{" "}
                    {formatMinorMoney(
                      application.requestedFeeMinor ??
                        application.minimumFeeMinor ??
                        0,
                      data.programme?.currencyCode ?? "GBP",
                    )}
                    {application.genreSnapshot.length
                      ? ` · ${application.genreSnapshot.join(", ")}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {application.status === "submitted" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={workflowPending || !data.canWrite}
                      onClick={() => review(application, "mark_under_review")}
                    >
                      Review
                    </Button>
                  ) : null}
                  {application.status === "submitted" ||
                  application.status === "under_review" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={workflowPending || !data.canWrite}
                      onClick={() => review(application, "shortlist")}
                    >
                      Shortlist
                    </Button>
                  ) : null}
                  {[
                    "submitted",
                    "under_review",
                    "shortlisted",
                    "offer_pending",
                  ].includes(application.status) ? (<div className="flex flex-wrap items-center gap-2"><Select value={billingInputs[`application:${application.id}`] ?? "support"} onValueChange={(value) => setBillingInputs((current) => ({ ...current, [`application:${application.id}`]: value as (typeof billingPositions)[number] }))}>
                        <SelectTrigger aria-label="Billing position"><SelectValue placeholder="Billing position" /></SelectTrigger>
                        <SelectContent>{billingPositions.map((position) => <SelectItem key={position} value={position} className="capitalize">{billingLabel(position)}</SelectItem>)}</SelectContent>
                      </Select><Button
                      size="sm"
                      disabled={workflowPending || !data.canWrite}
                      onClick={() => void offerApplication(application).catch((error: Error) => toast.error(`Could not send festival offer: ${error.message}`))}
                    >
                      Send offer
                    </Button></div>
                  ) : null}
                  {["submitted", "under_review", "shortlisted"].includes(
                    application.status,
                  ) ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={workflowPending || !data.canWrite}
                      onClick={() => review(application, "reject")}
                    >
                      Reject
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" /> Invite an act
          </CardTitle>
          <CardDescription>
            Search player bands or solo artists, choose the fee you want to
            offer, then send the invitation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search bands or artists"
              className="pl-9"
            />
          </div>
          {candidates.isLoading ? (
            <p className="text-sm text-muted-foreground">Finding acts…</p>
          ) : candidates.isError ? (
            <p className="text-sm text-destructive">
              Artist search is temporarily unavailable.
            </p>
          ) : (
            <div className="space-y-2">
              {(candidates.data?.items ?? []).slice(0, 12).map((candidate) => {
                const key = identityKey(candidate.identity);
                return (
                  <div
                    key={key}
                    className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-end sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="truncate">{candidate.displayName}</strong>
                        <Badge variant="secondary" className="capitalize">
                          {candidate.identity.type}
                        </Badge>
                        {candidate.relationshipState !== "none" ? (
                          <Badge variant="outline" className="capitalize">
                            {candidate.relationshipState}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Fame {candidate.fame}
                        {candidate.genres.length
                          ? ` · ${candidate.genres.join(", ")}`
                          : ""}
                        {" · suggested "}
                        {formatMinorMoney(
                          suggestedCandidateFee(candidate),
                          data.programme?.currencyCode ?? "GBP",
                        )}
                      </p>
                    </div>
                    <div className="flex w-full flex-col gap-1 sm:w-44">
                      <label
                        htmlFor={`festival-fee-${key}`}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Offer amount ({data.programme?.currencyCode ?? "GBP"})
                      </label>
                      <Input
                        id={`festival-fee-${key}`}
                        type="number"
                        min={0}
                        step="1"
                        inputMode="decimal"
                        value={candidateFeeInput(candidate)}
                        disabled={!data.canWrite || candidate.relationshipState !== "none"}
                        onChange={(event) =>
                          setFeeInputs((current) => ({
                            ...current,
                            [key]: event.target.value,
                          }))
                        }
                      />
                    </div>
                    <Select value={billingInputs[key] ?? "support"} onValueChange={(value) => setBillingInputs((current) => ({ ...current, [key]: value as (typeof billingPositions)[number] }))}>
                        <SelectTrigger aria-label="Billing position"><SelectValue placeholder="Billing position" /></SelectTrigger>
                        <SelectContent>{billingPositions.map((position) => <SelectItem key={position} value={position} className="capitalize">{billingLabel(position)}</SelectItem>)}</SelectContent>
                      </Select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={
                        workflowPending || !data.canWrite || candidate.relationshipState !== "none"
                      }
                      onClick={() => invite(candidate)}
                    >
                      Invite
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Invitations and offers</CardTitle>
            <CardDescription>
              Track replies without opening a separate contracts workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.invitations.length === 0 && data.offers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No invitations or offers yet.
              </p>
            ) : null}
            {data.invitations.map((invitation) => {
              const key = `invitation:${invitation.id}`;
              const suggestedFeeMinor = invitation.suggestedFeeMinor ?? 0;
              return (
                <div key={invitation.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{nameFor(invitation.identity)}</strong>
                    <Badge variant="outline" className="capitalize">
                      Invite: {deadlineAwareStatus(
                        invitation.status,
                        invitation.expiresAt,
                        ["draft", "sent", "viewed", "interested"],
                      ).replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Invited at{" "}
                    {formatMinorMoney(
                      suggestedFeeMinor,
                      data.programme?.currencyCode ?? "GBP",
                    )}{" "}
                    · expires {deadlineLabel(invitation.expiresAt)}
                  </p>
                  {["draft", "sent", "viewed", "interested"].includes(
                    invitation.status,
                  ) ? (
                    <Button
                      className="mt-2"
                      size="sm"
                      variant="outline"
                      disabled={workflowPending || !data.canWrite}
                      onClick={() => withdrawInvite(invitation)}
                    >
                      {withdrawInvitation.isPending ? "Withdrawing…" : "Withdraw invite"}
                    </Button>
                  ) : null}
                  {deadlineAwareStatus(invitation.status, invitation.expiresAt, ["interested"]) === "interested" ? (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                      <div className="flex-1 space-y-1">
                        <label
                          htmlFor={`festival-offer-${invitation.id}`}
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Final offer amount ({data.programme?.currencyCode ?? "GBP"})
                        </label>
                        <Input
                          id={`festival-offer-${invitation.id}`}
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          value={
                            feeInputs[key] ?? minorToMajorInput(suggestedFeeMinor)
                          }
                          onChange={(event) =>
                            setFeeInputs((current) => ({
                              ...current,
                              [key]: event.target.value,
                            }))
                          }
                        />
                      </div>
                      <Select value={billingInputs[key] ?? invitedBilling(invitation.message)} onValueChange={(value) => setBillingInputs((current) => ({ ...current, [key]: value as (typeof billingPositions)[number] }))}>
                        <SelectTrigger aria-label="Billing position"><SelectValue placeholder="Billing position" /></SelectTrigger>
                        <SelectContent>{billingPositions.map((position) => <SelectItem key={position} value={position} className="capitalize">{billingLabel(position)}</SelectItem>)}</SelectContent>
                      </Select>
                      <Button
                        size="sm"
                        disabled={workflowPending || !data.canWrite}
                        onClick={() => void offerInvitation(invitation).catch((error: Error) => toast.error(`Could not send festival offer: ${error.message}`))}
                      >
                        Send offer
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
            {data.offers.map((offer) => (
              <div key={offer.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{nameFor(offer.identity)}</strong>
                  <Badge variant="outline" className="capitalize">
                    Offer: {deadlineAwareStatus(
                      offer.status,
                      offer.responseDeadline,
                      ["draft", "sent", "countered"],
                    ).replaceAll("_", " ")}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatMinorMoney(offer.offeredFeeMinor, offer.currencyCode)} ·{" "}
                  {offer.setMinutes} minute set · {billingLabel(offer.billingPosition)}
                  {" · expires "}{deadlineLabel(offer.responseDeadline)}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {["sent", "countered"].includes(offer.status) ? <div className="flex flex-wrap items-center gap-2">
                    <Input aria-label={`Revised fee for ${nameFor(offer.identity)}`} inputMode="decimal" value={feeInputs[`offer:${offer.id}`] ?? minorToMajorInput(offer.offeredFeeMinor)} onChange={event => setFeeInputs(current => ({ ...current, [`offer:${offer.id}`]: event.target.value }))} />
                    <Button size="sm" variant="outline" disabled={!data.canWrite || counterOffer.isPending || parseFestivalFee(feeInputs[`offer:${offer.id}`] ?? minorToMajorInput(offer.offeredFeeMinor)) === null} onClick={() => {
                      const feeMinor = parseFestivalFee(feeInputs[`offer:${offer.id}`] ?? minorToMajorInput(offer.offeredFeeMinor));
                      if (feeMinor === null) return;
                      counterOffer.mutate({ p_offer_id: offer.id, p_expected_version: offer.offerVersion, p_terms: { feeMinor, setMinutes: offer.setMinutes }, p_idempotency_key: crypto.randomUUID() });
                    }}>Revise counteroffer</Button>
                  </div> : null}
                  {offer.status === "draft" || offer.status === "countered" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={workflowPending || !data.canWrite || deadlineAwareStatus(offer.status, offer.responseDeadline, ["draft", "countered"]) === "expired"}
                      onClick={() => { if (deadlineAwareStatus(offer.status, offer.responseDeadline, ["draft", "countered"]) !== "expired") resendOffer(offer); }}
                    >
                      <Send className="mr-2 h-4 w-4" /> Send offer
                    </Button>
                  ) : null}
                  {["draft", "sent", "countered"].includes(offer.status) ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={workflowPending || !data.canWrite}
                      onClick={() => withdrawCurrentOffer(offer)}
                    >
                      Withdraw offer
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Confirmed acts</CardTitle>
            <CardDescription>
              Accepted offers become Festival bookings. Stage placement is
              generated automatically later.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.bookings.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No acts are confirmed yet.
              </p>
            ) : (
              data.bookings.map((booking) => (
                <div key={booking.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{nameFor(booking.identity)}</strong>
                    <Badge variant="secondary" className="capitalize">
                      {booking.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatMinorMoney(
                      booking.totalCommitmentMinor,
                      booking.currencyCode,
                    )}{" "}
                    committed · {booking.setMinutes} minute set · {billingLabel(booking.billingPosition)}
                  </p>
                  {["confirmed", "awaiting_schedule"].includes(booking.status) && data.canWrite ? (
                    <div className="mt-2 max-w-52">
                      <Select value={booking.billingPosition} disabled={changeBilling.isPending || !data.canWrite} onValueChange={(position) => changeBilling.mutate({ bookingId: booking.id, position: position as (typeof billingPositions)[number] })}>
                        <SelectTrigger aria-label={`Billing position for ${nameFor(booking.identity)}`}><SelectValue /></SelectTrigger>
                        <SelectContent>{billingPositions.map((position) => <SelectItem key={position} value={position} className="capitalize">{billingLabel(position)}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {workflowError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>
            The line-up action could not be completed. {workflowError.message}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
