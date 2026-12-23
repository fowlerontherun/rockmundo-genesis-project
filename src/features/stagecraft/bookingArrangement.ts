import { draftIssues, parseStoredDraft, type ArrangementDraft, type DraftScope } from './arrangementDraft';
import { recordingArrangementVariant, type RecordingPlan } from './recordingPlan';
import type { RosterMember } from './rosterCapabilities';

export type BookingArrangementRequest = Readonly<{
  schemaVersion: 1;
  source: 'custom' | 'shared';
  revision: number | null;
  draft: ArrangementDraft;
}>;
export type BookingArrangementSnapshot = Readonly<{
  schemaVersion: 1;
  bookingId: string;
  songId: string;
  bandId: string | null;
  scopeId: string;
  source: BookingArrangementRequest['source'];
  revision: number | null;
  parts: ArrangementDraft['plan']['parts'];
  bookedProfileIds: readonly string[];
}>;
type Version = 'standard' | 'remix' | 'acoustic';
type Context = {
  scope: DraftScope;
  roster: readonly RosterMember[];
  bookedProfileIds: readonly string[];
  consentedProfileIds: readonly string[];
  version: Version;
};

export class BookingArrangementError extends Error {
  constructor(public readonly code: string) { super(code); this.name = 'BookingArrangementError'; }
}
function reject(code: string): never { throw new BookingArrangementError(code); }

/** Preparation contract only. Never infer shared revision identity after edits.
 * The server must reconstruct this from authenticated ownership, a locked
 * revision and verified participant/consent rows, not trust a browser payload. */
export function prepareBookingArrangement(plan: RecordingPlan, edited: boolean): BookingArrangementRequest {
  const source = plan.source === 'shared' && !edited ? 'shared' : 'custom';
  if (source === 'shared' && (!Number.isSafeInteger(plan.revision) || Number(plan.revision) < 1)) reject('invalid_shared_revision');
  return { schemaVersion: 1, source, revision: source === 'shared' ? plan.revision : null, draft: plan.draft };
}

/** Pure validation for eventual transaction/worker integration; it does not
 * authenticate, schedule, charge, or establish consent. No production caller. */
export function validateBookingArrangement(request: BookingArrangementRequest, context: Context, lockedShared?: {revision:number;draft:ArrangementDraft}): ArrangementDraft {
  if (request.schemaVersion !== 1 || !['custom','shared'].includes(request.source)) reject('invalid_request');
  const variant = recordingArrangementVariant(context.version);
  const draft = parseStoredDraft(JSON.stringify(request.draft), context.scope, variant);
  if (!draft || draftIssues(draft, context.roster).length) reject('invalid_arrangement');
  if (request.source === 'shared') {
    if (!lockedShared || lockedShared.revision !== request.revision || !Number.isSafeInteger(request.revision) || Number(request.revision)<1) reject('stale_shared_revision');
    const locked = parseStoredDraft(JSON.stringify(lockedShared.draft), context.scope, variant);
    if (!locked || JSON.stringify(locked) !== JSON.stringify(draft)) reject('shared_revision_mismatch');
  } else if (request.revision !== null) reject('unexpected_revision');
  const booked = new Set(context.bookedProfileIds);
  const consent = new Set(context.consentedProfileIds);
  for (const part of draft.plan.parts) {
    // Touring NPCs and other non-profile identities are deliberately excluded
    // until authoritative session-musician booking exists.
    if (part.performerId.startsWith('member:') || !booked.has(part.performerId)) reject('performer_not_booked');
    if (!consent.has(part.performerId)) reject('performer_consent_missing');
    if (!context.scope.bandId && part.performerId !== context.scope.profileId) reject('solo_scope_mismatch');
  }
  const uniqueParts = new Set(draft.plan.parts.map(p=>JSON.stringify([p.performerId,p.kind,p.role.trim().toLowerCase().replace(/[^a-z0-9]+/g,'_')])));
  if (uniqueParts.size !== draft.plan.parts.length) reject('duplicate_performance_role');
  return draft;
}

export function buildBookingArrangementSnapshot(bookingId:string, request:BookingArrangementRequest, context:Context, lockedShared?:{revision:number;draft:ArrangementDraft}):BookingArrangementSnapshot {
  if (!bookingId.trim()) reject('missing_booking_id');
  const draft=validateBookingArrangement(request,context,lockedShared);
  // Copy validated values; later editing a device draft must not mutate the snapshot.
  return Object.freeze({
    schemaVersion:1,bookingId,songId:context.scope.songId,bandId:context.scope.bandId,
    scopeId:context.scope.bandId??context.scope.profileId,source:request.source,revision:request.revision,
    parts:Object.freeze(draft.plan.parts.map(part=>Object.freeze({...part}))),
    bookedProfileIds:Object.freeze([...new Set(context.bookedProfileIds)].sort()),
  });
}
