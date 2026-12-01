-- #4227 follow-up: the atomic settlement RPC already locks and receipts each
-- payout, but its inputs must also be server-authoritative. The old owner
-- UPDATE grant let a player raise negotiated compensation/fame before the
-- trusted scheduler settled it. Keep contract reads and server writes.
REVOKE UPDATE ON public.player_film_contracts FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "Users can update own film_contracts"
  ON public.player_film_contracts;

-- Film activity timestamps, status and contract metadata must originate from
-- a trusted server action, not a user-created/edited calendar row. Preserve
-- regular player schedule management and the existing Festival exclusion.
ALTER POLICY "Users can create their own scheduled activities"
  ON public.player_scheduled_activities
  WITH CHECK (
    auth.uid() = user_id
    AND activity_type NOT IN ('festival_attendance', 'film_production')
  );

ALTER POLICY "Users can update their own scheduled activities"
  ON public.player_scheduled_activities
  USING (
    auth.uid() = user_id
    AND activity_type NOT IN ('festival_attendance', 'film_production')
  )
  WITH CHECK (
    auth.uid() = user_id
    AND activity_type NOT IN ('festival_attendance', 'film_production')
  );

ALTER POLICY "Users can delete their own scheduled activities"
  ON public.player_scheduled_activities
  USING (
    auth.uid() = user_id
    AND activity_type NOT IN ('festival_attendance', 'film_production')
  );

-- TRUNCATE bypasses RLS completely; it must never be available to players on
-- either of these financial/scheduling authorities.
REVOKE TRUNCATE ON public.player_film_contracts, public.player_scheduled_activities
  FROM PUBLIC, anon, authenticated;
