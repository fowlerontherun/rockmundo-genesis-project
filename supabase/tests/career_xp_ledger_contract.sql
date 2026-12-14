BEGIN;
DO $$
BEGIN
 IF has_table_privilege('authenticated','public.career_xp_events','INSERT')
 OR has_table_privilege('authenticated','public.career_xp_events','UPDATE')
 OR has_table_privilege('authenticated','public.career_xp_events','DELETE')
 OR has_table_privilege('anon','public.career_xp_events','SELECT')
 OR has_function_privilege('authenticated','private.capture_rehearsal_career_xp()','EXECUTE')
 THEN RAISE EXCEPTION 'career XP privilege regression'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relname='career_xp_events' AND c.relrowsecurity)
 THEN RAISE EXCEPTION 'career XP RLS missing'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.career_xp_events'::regclass
 AND contype='p' AND pg_get_constraintdef(oid)='PRIMARY KEY (profile_id, source_type, source_id)')
 THEN RAISE EXCEPTION 'career XP source deduplication missing'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='private.rehearsal_completion_receipts'::regclass
 AND tgname='capture_rehearsal_career_xp' AND tgenabled IN ('O','A'))
 THEN RAISE EXCEPTION 'rehearsal career XP trigger missing'; END IF;
END $$;
ROLLBACK;
