-- Run against staging AFTER applying the first-song starter repair.
-- Read-only structural checks; functional acceptance cases below require test
-- accounts and the normal RPC/worker path, not production player records.
DO $verify$
DECLARE
  v_start text := pg_get_functiondef('public.start_songwriting_session(uuid,uuid,integer,text,text,uuid)'::regprocedure);
  v_worker text := pg_get_functiondef('public.auto_complete_songwriting_sessions()'::regprocedure);
BEGIN
  IF to_regclass('private.first_song_starter_receipts') IS NULL THEN
    RAISE EXCEPTION 'starter receipt table missing';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class
          WHERE oid = 'private.first_song_starter_receipts'::regclass) THEN
    RAISE EXCEPTION 'starter receipt RLS disabled';
  END IF;
  IF has_table_privilege('authenticated','private.first_song_starter_receipts','INSERT')
     OR has_table_privilege('authenticated','private.first_song_starter_receipts','UPDATE')
     OR has_table_privilege('authenticated','private.first_song_starter_receipts','DELETE')
     OR has_table_privilege('anon','private.first_song_starter_receipts','SELECT') THEN
    RAISE EXCEPTION 'starter receipts exposed to players';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'private.first_song_starter_receipts'::regclass
      AND contype = 'p' AND pg_get_constraintdef(oid) = 'PRIMARY KEY (user_id)'
  ) THEN RAISE EXCEPTION 'account-level uniqueness missing'; END IF;
  IF strpos(v_start,'INSERT INTO private.first_song_starter_receipts') = 0
     OR strpos(v_worker,'UPDATE private.first_song_starter_receipts') = 0
     OR strpos(v_worker,'FOR UPDATE OF ss SKIP LOCKED') = 0 THEN
    RAISE EXCEPTION 'starter session integration missing';
  END IF;
  IF strpos(v_worker,'v_xp_earned :=') > strpos(v_worker,'UPDATE private.first_song_starter_receipts') THEN
    RAISE EXCEPTION 'starter boost must not precede XP calculation';
  END IF;
  RAISE NOTICE 'Starter session structural checks passed';
END;
$verify$;

-- Staging functional acceptance:
-- 1. Account created <7 days ago, no songs or completed sessions. Start a
--    1-hour session via normal UI. Confirm receipt belongs to correct profile,
--    project and session. Run normal cleanup after expiry; verify 2000/2000,
--    status completed, one session, ordinary XP and quality, then keep as-is.
-- 2. Replay cleanup concurrently twice. Verify one receipt, no additional
--    session completion or XP, no second project receives a starter bonus.
-- 3. Pause an eligible session before expiry; start same project again.
--    Verify receipt moves to new session; no bonus before that session settles.
-- 4. New account with second character, old account, and account with an
--    already-written song: verify no new receipt or boost is issued.
-- 5. Try direct receipt INSERT/UPDATE as authenticated. Must be denied.
-- 6. Apply repair twice in staging. Verify both RPCs remain unchanged on
--    second application and normal songwriting still completes normally.
