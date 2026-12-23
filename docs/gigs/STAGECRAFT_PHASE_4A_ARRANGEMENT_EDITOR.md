# Stagecraft phase 4A – song arrangement editor

Tracking #5550. Depends on merged #5551, #5552 and #5555.

The shared SongDetailDialog now contains a song arrangement draft editor for the active character's solo songs and the original band's authorised lineup managers. It uses get_band_operation_permissions and existing active roster fields for the band UI; these client gates are not server authorisation for any future writes. Covers owned by a different band are not supported by this slice.

Three independent variants (studio, live, acoustic/alternative) are available. Studio can select multiple instrumental overdubs. Live and alternative replace the selected physical instrument/vocal role of the same musician; incompatible concurrent singing is flagged. Acoustic is an alternate arrangement label, not a guaranteed acoustic instrumentation constraint. Solo owners can choose catalogue roles without implying skill or ownership. Defaults for bands use existing primary and vocal roles. No owned equipment IDs are accepted yet.

Explicit local save uses versioned, character/band/song/variant scoped browser storage. Unsaved changes survive switching variants within the mounted editor, not closing the dialog. Local drafts are not cloud-synced, shared or used in game calculations. A stale roster is revalidated before saving. Invalid or malformed storage is discarded and defaults restored. No database writes or changes to completed recordings/gig snapshots.

## Phase 4B persistence acceptance gate
- Audit actual live schemas, RLS, current active profile, original song ownership, band management and cover/repertoire grants. Preserve historical song/recording data.
- Introduce immutable arrangement revisions and current revision pointers scoped to owner character or owning/authorised repertoire band. Server authorises reads/writes and checks performer identity, active roster, canonical roles, allowed mode and duplicate/physical conflicts. Solo skill eligibility is checked when recording is booked, not inferred from a draft.
- Use optimistic revision checks and transactional writes, validate JSON boundaries and limits, prevent cross-character and cross-band access. Explicitly separate draft and booked snapshots. RLS default deny, no direct public writes. Add migration replay and adversarial permission tests before deployment.
- Replace browser-only storage with server save/load; allow explicit import of existing device drafts after revalidation. Add named arrangements and repertoire cover scopes; integrate recording and gig preparation only after server persistence is proven.

Nine Vitest cases cover default roles, per-song instrument switching with vocals, studio overdubs, alternate drafts, scope isolation, malformed storage, forged equipment and stale roster. Full CI, browser and DB validation pending. No migration was generated because the available runtime lacks Supabase CLI; no production DB action has been taken.
