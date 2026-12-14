-- The generic contribution writer is an internal helper, not a player API.
-- Existing SECURITY DEFINER adapters and manager-authorized attendance
-- / correction actions invoke it as their owner and remain functional.
REVOKE ALL ON FUNCTION public.insert_band_contribution_event(uuid,uuid,text,text,uuid,timestamptz,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.insert_band_contribution_event(uuid,uuid,text,text,uuid,timestamptz,jsonb)
  TO service_role;
DO $verify$
BEGIN
  IF has_function_privilege('anon','public.insert_band_contribution_event(uuid,uuid,text,text,uuid,timestamptz,jsonb)','EXECUTE')
    OR has_function_privilege('authenticated','public.insert_band_contribution_event(uuid,uuid,text,text,uuid,timestamptz,jsonb)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.insert_band_contribution_event(uuid,uuid,text,text,uuid,timestamptz,jsonb)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.finalise_rehearsal_attendance(uuid,jsonb)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.resolve_rehearsal_attendance_correction(uuid,text,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Unexpected contribution writer or attendance permissions'; END IF;
END;
$verify$;
