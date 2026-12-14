# Recording and rehearsal completion release gate — 2026-12-01

## Executed against production database

The two operator SQL harnesses use a nested PL/pgSQL exception subtransaction.
They make temporary fixtures from valid foreign-key references, assert outcomes,
raise a dedicated rollback sentinel, and verify that fixtures and progression
changes are gone. Any unexpected exception aborts the statement. They are not
client-facing APIs and must not be run as migrations or on an unattended schedule.

- `supabase/tests/recording_completion_rollback.sql`: passed. Claim uniqueness,
  wrong claim rejection, first award of 20 XP, duplicate award of zero,
  exact wallet change, paid completion receipt, duplicate finalization rejection,
  rollback of session/payment/grant/ledger/wallet.
- `supabase/tests/rehearsal_completion_rollback.sql`: initially failed with
  PostgreSQL 428C9 because finalization wrote to the generated
  `familiarity_percentage` column. Applied forward migration
  `20261201211539_fix_generated_rehearsal_familiarity_settlement.sql` to let
  PostgreSQL derive the percentage from minutes. A subsequent test exposed
  an ambiguous harness variable (corrected). Final run passed: funded two-hour
  rehearsal, exactly 120 minutes of single-song familiarity, chemistry and morale
  formulas, 30 XP per eligible recipient, unique reward records, receipt,
  duplicate settlement rejected, rollback of all tested rows and band/profile state.

## Remaining release gates

These exercises invoke the actual database functions and triggers, but deliberately
bypass real booking debit and Edge worker transport; they do not certify a full
client-to-server lifecycle. The recording harness supplies a server-side XP payload,
not a real audio/rendering outcome. Starter Studio Pass, setlist rehearsals,
recovery modifiers, skill XP deltas, expired claims, attendance corrections,
true concurrent transactions, real player sessions and frontend deployment remain
to be exercised. Rehearsal learning currently rewards active eligible members,
not solely independently verified attendees; that distinction requires a gameplay
policy review before using attendance to score Collaboration Week.

Do not activate Studio Week or Rehearsal Week based on synthetic receipts.
Require genuine paid or starter recording receipts and genuine funded rehearsal
receipts, check participant attribution and refund status, and confirm normal
worker runs. No changes to the current Spotlight/Live Music rotation.
