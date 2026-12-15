import { supabase } from "@/integrations/supabase/client";
import { GIG_EVENT_SCHEMA_VERSION, GIG_VIEWER_VERSION } from "../events/constants";
import { normalizeGigReplayCommerceSnapshot } from "../events/commerce";
import { isSupportedReplayVersion, validateGigViewerReplay } from "../events/schema";
import type { GigReplayStatus, GigViewerReplay, GigViewerReplayLoadState } from "../events/types";
import { normalizeCrowdTuning } from "../viewer/engine/CrowdTuning";
import logger from "@/lib/logger";
import { normalizeReplayLuthieryInstrument } from "@/features/luthiery/luthieryInstrument";
import { resolveStoredGigStageVisuals } from "./replayStageVisuals";
import {
  createGigExperienceLoadError,
  isGigSchemaCompatibilityError,
  logGigExperienceFallback,
} from "../diagnostics";

type ReplayPayload = {
  events?: unknown[];
  crowdTuning?: unknown;
  crowdTuningRevision?: unknown;
  commerce?: unknown;
  luthieryInstruments?: unknown;
  stageEquipment?: unknown;
  playerVisualsSnapshot?: unknown;
};
type RawReplayRow = Omit<ReplayRow, "viewer_version" | "event_schema_version"> & { viewer_version: unknown; event_schema_version: unknown };
type ReplayRow = { id: string; gig_id: string; gig_outcome_id: string; viewer_version: number; event_schema_version: number; simulation_seed: string; duration_ms: number; event_payload: ReplayPayload | unknown[]; generated_at: string; generation_status: GigReplayStatus; checksum: string | null };
/** Accept only bounded visual metadata; older replay payloads have no snapshot. */
export function normalizeReplayStageEquipment(raw: unknown): GigViewerReplay["stageEquipment"] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const result: NonNullable<GigViewerReplay["stageEquipment"]> = Object.create(null);
  for (const [id, items] of Object.entries(raw).slice(0, 128)) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !Array.isArray(items)) continue;
    const valid: NonNullable<GigViewerReplay["stageEquipment"]>[string] = [];
    for (const item of items.slice(0, 32)) {
      if (!item || (item.role !== "amplifier" && item.role !== "accessory" && item.role !== "vocals_microphone")) continue;
      if (!["band_owned", "member_owned", "rented", "venue_provided", "company_owned"].includes(item.source)) continue;
      if (typeof item.quality !== "number" || !Number.isFinite(item.quality) || item.quality < 0 || item.quality > 100) continue;
      const labels: { name?: string; brand?: string; category?: string; subcategory?: string } = {};
      for (const key of ["name", "brand", "category", "subcategory"] as const) {
        const value = item[key];
        if (typeof value === "string" && value.trim()) labels[key] = value.trim().slice(0, 120);
      }
      valid.push({ role: item.role, source: item.source, quality: item.quality, ...labels });
    }
    if (valid.length) result[id] = valid;
  }
  return result;
}

export interface GigViewerReplayResult { state: GigViewerReplayLoadState; replay: GigViewerReplay | null; reason?: string }

/**
 * Normalizes a stored version value at the database boundary. The
 * gig_viewer_replays.viewer_version column is TEXT (e.g. "2"); only strict
 * positive-integer numbers or numeric strings are accepted. Anything else
 * becomes NaN so strict compatibility checks still reject it.
 */
export function normalizeReplayVersion(value: unknown): number {
  if (typeof value === "number") return Number.isInteger(value) && value > 0 ? value : Number.NaN;
  if (typeof value === "string" && /^\s*\d+\s*$/.test(value)) {
    const parsed = Number(value.trim());
    return parsed > 0 ? parsed : Number.NaN;
  }
  return Number.NaN;
}

export function normalizeReplayRow(raw: RawReplayRow): ReplayRow {
  return { ...raw, viewer_version: normalizeReplayVersion(raw.viewer_version), event_schema_version: normalizeReplayVersion(raw.event_schema_version) };
}

/** Prefers ready rows on the current version, then ready supported rows, then pending/other rows. */
export function selectReplayRow(rows: ReplayRow[]): ReplayRow | undefined {
  const current = (c: ReplayRow) => c.viewer_version === GIG_VIEWER_VERSION && c.event_schema_version === GIG_EVENT_SCHEMA_VERSION;
  const supported = (c: ReplayRow) => isSupportedReplayVersion(c.viewer_version, c.event_schema_version);
  return rows.find((c) => c.generation_status === "ready" && current(c))
    ?? rows.find((c) => c.generation_status === "ready" && supported(c))
    ?? rows.find(current)
    ?? rows.find(supported)
    ?? rows[0];
}

export async function getGigViewerReplay(gigId: string): Promise<GigViewerReplayResult> {
  const { data, error } = await (supabase as any)
    .from("gig_viewer_replays")
    .select("id,gig_id,gig_outcome_id,viewer_version,event_schema_version,simulation_seed,duration_ms,event_payload,generated_at,generation_status,checksum")
    .eq("gig_id", gigId)
    .order("generated_at", { ascending: false })
    // Keep enough history to find a previously ready replay even after
    // several generating/failed retries. Five rows was too restrictive.
    .limit(100);
  if (error && isGigSchemaCompatibilityError(error)) {
    logGigExperienceFallback(
      gigId,
      "replay",
      "gig_viewer_replays",
      error,
      "treat the stored replay as unavailable and preserve report access",
    );
    return { state: "unavailable", replay: null, reason: "schema_unavailable" };
  }
  if (error) throw createGigExperienceLoadError(gigId, "replay", "gig_viewer_replays", error);
  const rows = ((data ?? []) as RawReplayRow[]).map(normalizeReplayRow);
  if (!rows.length) return { state: "unavailable", replay: null, reason: "legacy_unavailable" };
  // A newer retry may still be generating or may have failed. Prefer an already
  // completed compatible replay so a successful gig remains watchable.
  const row = selectReplayRow(rows)!;
  if (row.generation_status === "generating") return { state: "generating", replay: null };
  if (row.generation_status === "failed") return { state: "failed", replay: null };
  if (row.generation_status === "legacy_unavailable") return { state: "unavailable", replay: null, reason: "legacy_unavailable" };
  if (!isSupportedReplayVersion(row.viewer_version, row.event_schema_version)) {
    logGigExperienceFallback(
      gigId,
      "replay",
      "gig_viewer_replays",
      { code: "UNSUPPORTED_REPLAY_VERSION", message: `Viewer ${row.viewer_version}, event schema ${row.event_schema_version}` },
      "use the authoritative result report",
    );
    return { state: "unsupported_version", replay: null };
  }

  const payload = Array.isArray(row.event_payload) ? null : row.event_payload as ReplayPayload;
  const events = Array.isArray(row.event_payload) ? row.event_payload : payload?.events;
  const revision = Number(payload?.crowdTuningRevision);
  const commerce = normalizeGigReplayCommerceSnapshot(payload?.commerce);
  const luthieryInstruments = (() => {
    if (!payload?.luthieryInstruments || typeof payload.luthieryInstruments !== "object" || Array.isArray(payload.luthieryInstruments)) return null;
    const resolved: NonNullable<GigViewerReplay["luthieryInstruments"]> = {};
    for (const [profileId, raw] of Object.entries(payload.luthieryInstruments as Record<string, unknown>)) {
      const visual = normalizeReplayLuthieryInstrument(raw);
      if (visual) resolved[profileId] = visual;
    }
    return Object.keys(resolved).length ? resolved : null;
  })();
  if (payload?.commerce != null && !commerce) {
    logGigExperienceFallback(
      gigId,
      "replay",
      "gig_viewer_replays.event_payload.commerce",
      { code: "MALFORMED_REPLAY_COMMERCE", message: `Replay ${row.id} has an invalid commerce snapshot` },
      "use the authoritative result report",
    );
    return { state: "failed", replay: null, reason: "malformed_replay" };
  }
  const replay: GigViewerReplay = {
    id: row.id,
    gigId: row.gig_id,
    gigOutcomeId: row.gig_outcome_id,
    viewerVersion: row.viewer_version,
    eventSchemaVersion: row.event_schema_version,
    simulationSeed: row.simulation_seed,
    durationMs: row.duration_ms,
    generatedAt: row.generated_at,
    events: (events ?? []) as GigViewerReplay["events"],
    checksum: row.checksum,
    status: row.generation_status,
    crowdTuning: payload?.crowdTuning ? normalizeCrowdTuning(payload.crowdTuning as any) : null,
    crowdTuningRevision: Number.isFinite(revision) && revision > 0 ? revision : null,
    commerce,
    luthieryInstruments,
    stageEquipment: normalizeReplayStageEquipment(payload?.stageEquipment),
    playerModelsSnapshot: resolveStoredGigStageVisuals(payload?.playerVisualsSnapshot),
  };
  const validation = validateGigViewerReplay(replay);
  if (!validation.valid) {
    logGigExperienceFallback(
      gigId,
      "replay",
      "gig_viewer_replays.event_payload",
      { code: "MALFORMED_REPLAY", message: validation.errors.join("; ") },
      "use the authoritative result report",
    );
    return { state: "failed", replay: null, reason: "malformed_replay" };
  }
  logger.info("Gig viewer replay loaded", { scope: "gig-experience", gigId, replayId: row.id, eventCount: replay.events.length, durationMs: replay.durationMs, crowdTuningRevision: replay.crowdTuningRevision });
  return { state: "ready", replay };
}
