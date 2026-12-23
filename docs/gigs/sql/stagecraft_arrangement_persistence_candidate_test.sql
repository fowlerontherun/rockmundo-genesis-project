-- Run only on an isolated database after applying the review candidate.
-- No fixtures or persistent writes; all checks run under the database test owner.
BEGIN;
DO $test$
DECLARE
  song uuid := '11111111-1111-4111-8111-111111111111';
  actor uuid := '22222222-2222-4222-8222-222222222222';
  guitar jsonb := '{"id":"g","performerId":"22222222-2222-4222-8222-222222222222","role":"Electric Guitar","kind":"instrument"}';
  keys jsonb := '{"id":"k","performerId":"22222222-2222-4222-8222-222222222222","role":"Keyboards","kind":"instrument"}';
  vocal jsonb := '{"id":"v","performerId":"22222222-2222-4222-8222-222222222222","role":"Lead Vocals","kind":"vocal"}';
  trumpet jsonb := '{"id":"t","performerId":"22222222-2222-4222-8222-222222222222","role":"Trumpet","kind":"instrument"}';
  draft jsonb;
  bad jsonb;
BEGIN
  IF has_table_privilege('authenticated','stagecraft_private.arrangement_revisions','SELECT')
    OR has_table_privilege('authenticated','stagecraft_private.arrangement_revisions','INSERT')
    OR has_table_privilege('authenticated','stagecraft_private.arrangement_revisions','UPDATE')
    OR has_table_privilege('authenticated','stagecraft_private.arrangement_revisions','DELETE')
    OR has_table_privilege('anon','stagecraft_private.arrangement_revisions','SELECT')
  THEN RAISE EXCEPTION 'unexpected direct revision grant'; END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='stagecraft_private' AND c.relname='arrangement_revisions' AND c.relrowsecurity)
  THEN RAISE EXCEPTION 'RLS not enabled'; END IF;
  IF has_function_privilege('anon','public.get_stagecraft_arrangement(uuid,text)','EXECUTE')
    OR has_function_privilege('anon','public.save_stagecraft_arrangement(uuid,text,integer,jsonb)','EXECUTE')
    OR has_function_privilege('authenticated','stagecraft_private.validate_draft(uuid,text,jsonb,text,uuid)','EXECUTE')
    OR has_function_privilege('authenticated','stagecraft_private.authorized_scope(uuid,boolean)','EXECUTE')
  THEN RAISE EXCEPTION 'unexpected RPC grant'; END IF;
  IF NOT has_function_privilege('authenticated','public.get_stagecraft_arrangement(uuid,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.save_stagecraft_arrangement(uuid,text,integer,jsonb)','EXECUTE')
  THEN RAISE EXCEPTION 'missing RPC grants'; END IF;
  draft:=jsonb_build_object('variant','live','plan',jsonb_build_object('schemaVersion',1,'songId',song,'parts',jsonb_build_array(guitar,vocal)));
  PERFORM stagecraft_private.validate_draft(song,'live',draft,'profile',actor);
  PERFORM stagecraft_private.validate_draft(song,'studio',jsonb_set(jsonb_set(draft,'{variant}','"studio"'),'{plan,parts}',jsonb_build_array(guitar,keys,vocal)),'profile',actor);
  FOREACH bad IN ARRAY ARRAY[
    jsonb_set(draft,'{plan,parts}',jsonb_build_array(guitar,keys)),
    jsonb_set(draft,'{plan,parts}',jsonb_build_array(trumpet,vocal)),
    jsonb_set(draft,'{plan,parts}',jsonb_build_array(guitar,guitar)),
    jsonb_set(draft,'{plan,parts}',jsonb_build_array(guitar||'{"equipment":{"id":"forged"}}'::jsonb)),
    jsonb_set(draft,'{plan,parts}',jsonb_build_array(guitar||'{"performerId":"stranger"}'::jsonb)),
    jsonb_set(draft,'{plan,parts}',jsonb_build_array(guitar||'{"role":"manager"}'::jsonb)),
    jsonb_set(draft,'{plan,parts}',jsonb_build_array(guitar||'{"kind":"vocal"}'::jsonb)),
    jsonb_set(draft,'{plan,parts}','[]'),
    jsonb_set(draft,'{plan,schemaVersion}','2'),
    jsonb_set(draft,'{plan,songId}','"wrong"')
  ] LOOP
    BEGIN
      PERFORM stagecraft_private.validate_draft(song,'live',bad,'profile',actor);
      RAISE EXCEPTION 'invalid draft unexpectedly accepted: %',bad;
    EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
    END;
  END LOOP;
  -- Explicitly unauthenticated caller, even when invoked by test owner.
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  BEGIN
    PERFORM public.get_stagecraft_arrangement(song,'live');
    RAISE EXCEPTION 'unauthenticated read accepted';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.save_stagecraft_arrangement(song,'live',0,draft);
    RAISE EXCEPTION 'unauthenticated write accepted';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
END;
$test$;
ROLLBACK;
