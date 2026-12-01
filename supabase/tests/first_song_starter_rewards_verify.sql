-- Run on staging after BOTH first-song starter production repairs.
-- Read-only assertions about exposed privileges and payment integration.
DO $verify$
DECLARE
  v_def text;
  v_target regprocedure;
BEGIN
  IF to_regclass('private.first_song_starter_receipts') IS NULL THEN
    RAISE EXCEPTION 'starter receipts missing';
  END IF;
  IF has_table_privilege('authenticated','private.first_song_starter_receipts','UPDATE')
    OR has_table_privilege('authenticated','private.first_song_starter_receipts','INSERT') THEN
    RAISE EXCEPTION 'player can mint starter benefits';
  END IF;
  IF has_function_privilege('anon','public.redeem_first_song_rehearsal_drink(uuid,uuid)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.redeem_first_song_rehearsal_drink(uuid,uuid)','EXECUTE')
    OR has_function_privilege('anon','public.get_first_song_starter_rewards(uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'incorrect starter RPC permissions';
  END IF;
  v_target := COALESCE(to_regprocedure('public._confirm_recording_session_atomic_unchecked(uuid,uuid,text,uuid,integer,text,text,text,integer,timestamptz,timestamptz,text,text)'),
    'public.confirm_recording_session_atomic(uuid,uuid,text,uuid,integer,text,text,text,integer,timestamptz,timestamptz,text,text)'::regprocedure);
  v_def := pg_get_functiondef(v_target);
  IF strpos(v_def,'v_starter_requested')=0 OR strpos(v_def,'pass_used_at=now()')=0
    OR strpos(v_def,'_debit_atomic_booking_payment')=0
    OR strpos(v_def,'starter_booking_idempotency_mismatch')=0
    OR strpos(v_def,'starter_pass_requires_local_public_studio')=0 THEN
    RAISE EXCEPTION 'starter booking integration missing';
  END IF;
  IF strpos(v_def,'pass_used_at=now()') < strpos(v_def,'RETURNING id INTO v_recording_id') THEN
    RAISE EXCEPTION 'pass consumed before booking creation';
  END IF;
  RAISE NOTICE 'Starter reward structure verified';
END;
$verify$;
-- Staging acceptance (perform using authenticated test accounts):
-- 1. Finish the reserved one-hour session; convert the project using keep as-is.
--    Verify get_first_song_starter_rewards returns the linked solo song.
-- 2. Redeem drink twice (also concurrently). Verify one timestamp and 100%.
--    Wrong song, other profile, archived or band song, and anonymous must fail.
-- 3. Book eligible four-hour self-produced standard solo demo in current city
--    using payment source starter. Verify unchanged cash, zero total_cost,
--    zero booking_payments.amount_minor, studio revenue zero, receipt linked,
--    payment_source personal and session_data.starter_pass_used true.
-- 4. Concurrent same-key calls return same booking; a distinct key fails.
--    Invalid/occupied slot and upgrades fail without consuming the pass.
-- 5. Cancel before start: zero refund, receipt stays spent (explicit UI policy).
-- 6. Ordinary paid booking still debits normal cost; no starter receipt changes.
-- 7. Verify desktop/mobile dashboard and recording UI show server-backed state.
