-- MANUAL ONLY. Proposed least-privilege repair for PostgreSQL 17.
-- Run first on disposable restore, then review separately for production.
-- Does not alter row-level DML privileges, policies, functions or balances.
BEGIN;
SET LOCAL lock_timeout='5s';
REVOKE TRUNCATE, MAINTAIN ON TABLE public.bank_accounts, public.bank_transactions,
  public.savings_goals, public.player_banking_operations FROM PUBLIC, anon, authenticated;
DO $verify$
DECLARE r record;
BEGIN
 FOR r IN SELECT c.oid, c.relname, p.oid AS role_oid, p.rolname
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 CROSS JOIN pg_roles p
 WHERE n.nspname='public' AND c.relname IN ('bank_accounts','bank_transactions','savings_goals','player_banking_operations')
 AND p.rolname IN ('anon','authenticated')
 LOOP
  IF has_table_privilege(r.role_oid,r.oid,'TRUNCATE,MAINTAIN') THEN
   RAISE EXCEPTION 'Unresolved inherited maintenance privilege on % for %',r.relname,r.rolname;
  END IF;
 END LOOP;
END;
$verify$;
COMMIT;
