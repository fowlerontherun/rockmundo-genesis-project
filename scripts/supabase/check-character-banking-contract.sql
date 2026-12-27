-- Read-only comparison of the deployed banking shape and privileges.
-- Intended for both source and disposable restored baseline, not gameplay writes.
WITH expected(name) AS (VALUES ('bank_accounts'),('bank_transactions'),('player_banking_operations'),('savings_goals')),
relations AS (SELECT name,to_regclass('public.'||name) AS oid FROM expected)
SELECT r.name, r.oid IS NOT NULL AS present,
 c.relrowsecurity AS rls_enabled,
 (SELECT count(*) FROM pg_attribute a WHERE a.attrelid=r.oid AND a.attnum>0 AND NOT a.attisdropped) AS columns,
 EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=r.oid AND a.attname='profile_id' AND a.attnotnull AND NOT a.attisdropped) AS nonnull_profile_id,
 EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=r.oid AND a.attname='linked_finance_account_id' AND NOT a.attisdropped) AS linked_finance_account_id,
 CASE WHEN r.oid IS NOT NULL THEN has_table_privilege('authenticated',r.oid,'SELECT') END AS authenticated_select,
 CASE WHEN r.oid IS NOT NULL THEN has_table_privilege('authenticated',r.oid,'INSERT,UPDATE,DELETE,TRUNCATE') END AS authenticated_any_mutation,
 CASE WHEN r.oid IS NOT NULL THEN has_table_privilege('anon',r.oid,'TRUNCATE') END AS anon_truncate,
 CASE WHEN r.oid IS NOT NULL THEN has_table_privilege('authenticated',r.oid,'MAINTAIN') END AS authenticated_maintain
FROM relations r LEFT JOIN pg_class c ON c.oid=r.oid ORDER BY r.name;
