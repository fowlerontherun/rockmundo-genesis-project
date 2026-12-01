-- Recording bookings, cancellations, polish and settlement already use
-- authorized RPCs or trusted workers. The browser needs SELECT, not direct
-- mutations of booking identity, time, funding, claims or outcome fields.
-- Preserve existing SELECT grants, RLS, RPC grants and service access.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.recording_sessions FROM PUBLIC, anon, authenticated;

-- Fail the migration if an inherited or column-level grant still exposes
-- a write, or if the normal authenticated read/worker paths were lost.
DO $verify$
DECLARE
  v_role text;
BEGIN
  FOREACH v_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF has_any_column_privilege(v_role,'public.recording_sessions','INSERT')
       OR has_any_column_privilege(v_role,'public.recording_sessions','UPDATE')
       OR has_table_privilege(v_role,'public.recording_sessions','DELETE')
       OR has_table_privilege(v_role,'public.recording_sessions','TRUNCATE')
       OR has_any_column_privilege(v_role,'public.recording_sessions','REFERENCES')
       OR has_table_privilege(v_role,'public.recording_sessions','TRIGGER') THEN
      RAISE EXCEPTION 'Unexpected recording session write privilege for %', v_role;
    END IF;
  END LOOP;
  IF NOT has_table_privilege('authenticated','public.recording_sessions','SELECT')
     OR NOT has_table_privilege('service_role','public.recording_sessions','SELECT')
     OR NOT has_table_privilege('service_role','public.recording_sessions','INSERT')
     OR NOT has_table_privilege('service_role','public.recording_sessions','UPDATE')
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='public.recording_sessions'::regclass AND relrowsecurity) THEN
    RAISE EXCEPTION 'Recording read, RLS or worker privileges unexpectedly changed';
  END IF;
END;
$verify$;
