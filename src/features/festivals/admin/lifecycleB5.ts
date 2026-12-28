import { supabase } from "@/integrations/supabase/client";

export type FestivalLineupSlot = {
  id: string;
  stageId: string;
  stageName: string;
  dayNumber: number;
  slotNumber: number;
  slotType: string;
  startAt: string;
  endAt: string;
  bandId: string | null;
  bandName: string | null;
  contractId: string | null;
  isNpcDj: boolean;
  npcDjName: string | null;
  npcDjGenre: string | null;
  npcDjQuality: number | null;
  allocatedSetMinutes: number | null;
  setlistId: string | null;
  setlistStatus: string;
  setlistTotalSeconds: number;
  setlistMaximumSeconds: number | null;
  hasSetlist: boolean;
  setlistReady: boolean;
  withinAllocation: boolean | null;
  remainingSeconds: number | null;
};

export type FestivalArtistScheduleQueue = {
  editionId: string;
  bookings: Array<{
    id: string;
    artistType: string;
    bandId: string | null;
    bandName: string | null;
    status: string;
    setMinutes: number;
    billingPosition: string;
    agreedFeeMinor: number;
    currencyCode: string;
    preferredDate: string | null;
    preferredStageId: string | null;
    supported: boolean;
    unsupportedReason: string | null;
  }>;
  slots: Array<{
    id: string;
    stageId: string;
    stageName: string;
    dayNumber: number;
    slotNumber: number;
    slotType: string;
    startAt: string;
    endAt: string;
  }>;
  lineup: FestivalLineupSlot[];
};

export type FestivalEditionAuditEvent = {
  id: string;
  actor_profile_id?: string | null;
  actor_name?: string | null;
  authority?: string | null;
  operation?: string | null;
  target_type?: string | null;
  target_id?: string | null;
  reason?: string | null;
  before_snapshot?: unknown;
  after_snapshot?: unknown;
  created_at?: string | null;
};

export async function fetchFestivalArtistScheduleQueue(editionId: string): Promise<FestivalArtistScheduleQueue> {
  const { data, error } = await (supabase as any).rpc("get_festival_artist_booking_schedule_queue", { p_edition_id: editionId });
  if (error) throw error;
  if (data?.editionId !== editionId || !Array.isArray(data.bookings) || !Array.isArray(data.slots) ||
      (data.lineup != null && !Array.isArray(data.lineup))) {
    throw new Error("festival_schedule_queue_invalid");
  }
  return {
    editionId,
    bookings: data.bookings,
    slots: data.slots,
    lineup: Array.isArray(data?.lineup) ? data.lineup : [],
  };
}

export async function finaliseFestivalArtistBookingSlot(input: { bookingId: string; stageSlotId: string; idempotencyKey: string }) {
  const { data, error } = await (supabase as any).rpc("finalise_festival_artist_booking_slot", {
    p_artist_booking_id: input.bookingId,
    p_stage_slot_id: input.stageSlotId,
    p_idempotency_key: input.idempotencyKey,
  });
  if (error) throw error;
  if (data?.bookingId !== input.bookingId || data.stageSlotId !== input.stageSlotId ||
      typeof data.contractId !== "string" || !data.contractId.trim()) {
    throw new Error("festival_slot_confirmation_invalid");
  }
  return data as { bookingId: string; contractId: string; stageSlotId: string; replayed: boolean };
}

export async function moveFestivalArtistBookingSlot(input: {
  contractId: string;
  targetStageSlotId: string;
  expectedCurrentStageSlotId: string;
}) {
  const { data, error } = await (supabase as any).rpc("move_festival_artist_booking_slot", {
    p_contract_id: input.contractId,
    p_target_stage_slot_id: input.targetStageSlotId,
    p_expected_current_stage_slot_id: input.expectedCurrentStageSlotId,
  });
  if (error) throw error;
  if (data?.contractId !== input.contractId || data.stageSlotId !== input.targetStageSlotId) {
    throw new Error("festival_slot_move_unconfirmed");
  }
  return data as {
    contractId: string;
    bookingId?: string;
    previousStageSlotId: string;
    stageSlotId: string;
    contractVersion: number;
    replayed: boolean;
  };
}

export async function setFestivalStageSlotNpcDj(input: {
  stageSlotId: string;
  enabled: boolean;
  name?: string;
  genre?: string;
  quality?: number;
}) {
  const { data, error } = await (supabase as any).rpc("set_festival_stage_slot_npc_dj", {
    p_stage_slot_id: input.stageSlotId,
    p_enabled: input.enabled,
    p_name: input.name ?? null,
    p_genre: input.genre ?? null,
    p_quality: input.quality ?? 50,
  });
  if (error) throw error;
  if (data?.stageSlotId !== input.stageSlotId || data.isNpcDj !== input.enabled) {
    throw new Error("festival_dj_change_unconfirmed");
  }
  return data as {
    stageSlotId: string;
    isNpcDj: boolean;
    npcDjName?: string | null;
    npcDjGenre?: string | null;
    npcDjQuality?: number | null;
    replayed: boolean;
  };
}

export async function fetchFestivalEditionAuditLog(editionId: string): Promise<FestivalEditionAuditEvent[]> {
  const { data, error } = await (supabase as any).rpc("get_festival_edition_audit_log", { p_edition_id: editionId, p_limit: 200 });
  if (error) throw error;
  return Array.isArray(data?.events) ? data.events : [];
}
