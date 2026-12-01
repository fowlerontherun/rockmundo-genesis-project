-- Read-only production-safe verification; creates no contracts or rewards.
DO $check$
BEGIN
  IF has_table_privilege('anon', 'public.player_film_contracts', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.player_film_contracts', 'UPDATE')
     OR has_table_privilege('anon', 'public.player_film_contracts', 'TRUNCATE')
     OR has_table_privilege('authenticated', 'public.player_film_contracts', 'TRUNCATE')
     OR has_table_privilege('anon', 'public.player_scheduled_activities', 'TRUNCATE')
     OR has_table_privilege('authenticated', 'public.player_scheduled_activities', 'TRUNCATE')
  THEN RAISE EXCEPTION 'film_untrusted_table_writes_allowed'; END IF;

  IF NOT has_table_privilege('authenticated', 'public.player_film_contracts', 'SELECT')
     OR NOT has_table_privilege('service_role', 'public.player_film_contracts', 'UPDATE')
     OR NOT has_table_privilege('service_role', 'public.player_scheduled_activities', 'INSERT')
  THEN RAISE EXCEPTION 'film_server_or_player_read_access_missing'; END IF;

  IF (SELECT count(*) FROM pg_policies
      WHERE schemaname='public' AND tablename='player_film_contracts'
        AND policyname='Users can update own film_contracts') <> 0
  THEN RAISE EXCEPTION 'film_contract_owner_update_policy_remains'; END IF;

  IF (SELECT count(*) FROM pg_policies
      WHERE schemaname='public' AND tablename='player_scheduled_activities'
        AND policyname IN (
          'Users can create their own scheduled activities',
          'Users can update their own scheduled activities',
          'Users can delete their own scheduled activities'
        )
        AND (coalesce(qual,'') LIKE '%film_production%'
             OR coalesce(with_check,'') LIKE '%film_production%')) <> 3
  THEN RAISE EXCEPTION 'film_schedule_authority_policy_missing'; END IF;

  IF EXISTS (SELECT 1 FROM pg_policies
      WHERE schemaname='public' AND tablename='player_scheduled_activities'
        AND policyname='Users can update their own scheduled activities'
        AND (qual NOT LIKE '%film_production%'
             OR with_check NOT LIKE '%film_production%'))
  THEN RAISE EXCEPTION 'film_schedule_update_transition_not_guarded'; END IF;
END $check$;
SELECT 'film_contract_authority_verified' AS result;
