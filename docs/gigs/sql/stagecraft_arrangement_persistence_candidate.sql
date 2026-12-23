-- REVIEW CANDIDATE ONLY. Generate a timestamped migration with the Supabase CLI
-- after isolated replay and authorization tests. Do not run on production.
BEGIN;
CREATE SCHEMA stagecraft_private;
REVOKE ALL ON SCHEMA stagecraft_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA stagecraft_private TO authenticated;

CREATE TABLE stagecraft_private.arrangement_revisions (
  song_id uuid NOT NULL,
  scope_kind text NOT NULL CHECK (scope_kind IN ('profile','band')),
  scope_id uuid NOT NULL,
  variant text NOT NULL CHECK (variant IN ('studio','live','acoustic')),
  revision integer NOT NULL CHECK (revision > 0),
  draft jsonb NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(song_id,scope_kind,scope_id,variant,revision)
);
ALTER TABLE stagecraft_private.arrangement_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE stagecraft_private.arrangement_revisions FROM PUBLIC, anon, authenticated;
-- No direct grants or policies: only narrowly scoped RPCs can access rows.
-- No cascading FKs: source deletion/transfer must not rewrite immutable history
-- or block existing song/account deletion. Future retention policy required.

CREATE FUNCTION stagecraft_private.role_key(v text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT trim(both '_' from regexp_replace(lower(btrim(coalesce(v,''))), '[^a-z0-9]+','_','g'))
$$;
CREATE FUNCTION stagecraft_private.role_info(v text)
RETURNS TABLE(kind text, can_sing boolean)
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT r.kind,r.can_sing FROM (VALUES
    ('12_string_guitar','instrument',true),
    ('accordion','instrument',true),
    ('acoustic_guitar','instrument',true),
    ('ad_libs_and_vocal_fx','vocal',true),
    ('ad_libs_vocal_fx','vocal',true),
    ('african_drumming','instrument',true),
    ('african_drums','instrument',true),
    ('alto_sax','instrument',false),
    ('alto_saxophone','instrument',false),
    ('analog_synth','instrument',true),
    ('analog_synthesizer','instrument',true),
    ('backing_vocals','vocal',true),
    ('bagpipes','instrument',false),
    ('balalaika','instrument',true),
    ('banjo','instrument',true),
    ('bari_sax','instrument',false),
    ('baritone_saxophone','instrument',false),
    ('basic_rapping','vocal',true),
    ('basic_singing','vocal',true),
    ('bass','instrument',true),
    ('bass_guitar','instrument',true),
    ('bassist','instrument',true),
    ('bassoon','instrument',false),
    ('battle_rap','vocal',true),
    ('biwa','instrument',true),
    ('bouzouki','instrument',true),
    ('cajon','instrument',true),
    ('celesta','instrument',true),
    ('cello','instrument',true),
    ('charango','instrument',true),
    ('clarinet','instrument',false),
    ('classical_guitar','instrument',true),
    ('classical_piano','instrument',true),
    ('clavinet','instrument',true),
    ('concertina','instrument',true),
    ('cornet','instrument',false),
    ('didgeridoo','instrument',false),
    ('digital_synth','instrument',true),
    ('digital_synthesizer','instrument',true),
    ('dj','instrument',true),
    ('dj_scratching','instrument',true),
    ('dobro','instrument',true),
    ('dobro_resonator','instrument',true),
    ('double_bass','instrument',true),
    ('drum_kit','instrument',true),
    ('drummer','instrument',true),
    ('drums','instrument',true),
    ('electric_guitar','instrument',true),
    ('electronic_drums','instrument',true),
    ('erhu','instrument',true),
    ('euphonium','instrument',false),
    ('eurorack','instrument',true),
    ('eurorack_modular','instrument',true),
    ('ewi','instrument',false),
    ('flow_and_cadence','vocal',true),
    ('flow_cadence','vocal',true),
    ('flugelhorn','instrument',false),
    ('flute','instrument',false),
    ('frame_drum','instrument',true),
    ('freestyle','vocal',true),
    ('freestyle_rap','vocal',true),
    ('french_horn','instrument',false),
    ('gamelan','instrument',true),
    ('glockenspiel','instrument',true),
    ('guitar','instrument',true),
    ('guitarist','instrument',true),
    ('guzheng','instrument',true),
    ('hammond_organ','instrument',true),
    ('harmonica','instrument',false),
    ('harp','instrument',true),
    ('harpsichord','instrument',true),
    ('jazz_drums','instrument',true),
    ('jazz_piano','instrument',true),
    ('kalimba','instrument',true),
    ('kalimba_mbira','instrument',true),
    ('keyboard','instrument',true),
    ('keyboards','instrument',true),
    ('keys','instrument',true),
    ('keytar','instrument',true),
    ('kora','instrument',true),
    ('lap_steel','instrument',true),
    ('lap_steel_guitar','instrument',true),
    ('latin_percussion','instrument',true),
    ('lead_guitar','instrument',true),
    ('lead_vocals','vocal',true),
    ('loop_station','instrument',true),
    ('mandolin','instrument',true),
    ('marimba','instrument',true),
    ('mellotron','instrument',true),
    ('mpc','instrument',true),
    ('mpc_maschine','instrument',true),
    ('oboe','instrument',false),
    ('oud','instrument',true),
    ('pan_flute','instrument',false),
    ('pedal_steel','instrument',true),
    ('pedal_steel_guitar','instrument',true),
    ('percussion','instrument',true),
    ('pianist','instrument',true),
    ('piano','instrument',true),
    ('piccolo','instrument',false),
    ('pipe_organ','instrument',true),
    ('push_launchpad','instrument',true),
    ('rap','vocal',true),
    ('rap_songwriting','vocal',true),
    ('rapping','vocal',true),
    ('recorder','instrument',false),
    ('rhodes','instrument',true),
    ('rhodes_piano','instrument',true),
    ('rhythm_guitar','instrument',true),
    ('rock_drums','instrument',true),
    ('saxophone','instrument',false),
    ('shamisen','instrument',true),
    ('singer','vocal',true),
    ('singing','vocal',true),
    ('sitar','instrument',true),
    ('snare','instrument',true),
    ('snare_drum','instrument',true),
    ('soprano_sax','instrument',false),
    ('soprano_saxophone','instrument',false),
    ('sousaphone','instrument',false),
    ('steelpan','instrument',true),
    ('synth','instrument',true),
    ('synthesizer','instrument',true),
    ('tabla','instrument',true),
    ('taiko','instrument',true),
    ('tenor_sax','instrument',false),
    ('tenor_saxophone','instrument',false),
    ('theremin','instrument',true),
    ('timpani','instrument',true),
    ('tin_whistle','instrument',false),
    ('trombone','instrument',false),
    ('trumpet','instrument',false),
    ('tuba','instrument',false),
    ('turntablism','instrument',true),
    ('uilleann','instrument',false),
    ('uilleann_pipes','instrument',false),
    ('ukulele','instrument',true),
    ('upright_bass','instrument',true),
    ('vibraphone','instrument',true),
    ('viola','instrument',true),
    ('violin','instrument',true),
    ('vocal','vocal',true),
    ('vocal_performance','vocal',true),
    ('vocal_performance_skills','vocal',true),
    ('vocals','vocal',true),
    ('vocoder','instrument',true),
    ('wurlitzer','instrument',true),
    ('xylophone','instrument',true)
 ) AS r(role_key,kind,can_sing)
 WHERE r.role_key=stagecraft_private.role_key(v)
$$;

-- Scope is derived from the current song, never accepted from the caller.
-- Read access for active band members, write access for existing managers.
CREATE FUNCTION stagecraft_private.authorized_scope(p_song_id uuid,p_write boolean)
RETURNS TABLE(scope_kind text,scope_id uuid,actor uuid)
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 v_actor uuid := public.current_profile_id();
 v_song public.songs%ROWTYPE;
 v_member public.band_members%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR v_actor IS NULL OR NOT EXISTS(
   SELECT 1 FROM public.profiles p WHERE p.id=v_actor AND p.user_id=auth.uid()
     AND p.is_active IS TRUE AND p.died_at IS NULL AND p.deleted_at IS NULL
 ) THEN RAISE EXCEPTION 'stagecraft_access_denied' USING ERRCODE='42501'; END IF;
 IF p_write THEN
   SELECT * INTO v_song FROM public.songs s WHERE s.id=p_song_id FOR SHARE;
 ELSE
   SELECT * INTO v_song FROM public.songs s WHERE s.id=p_song_id;
 END IF;
 IF NOT FOUND OR coalesce(v_song.archived,false) THEN
   RAISE EXCEPTION 'stagecraft_access_denied' USING ERRCODE='42501';
 END IF;
 IF v_song.band_id IS NULL THEN
   IF v_song.profile_id IS DISTINCT FROM v_actor THEN
     RAISE EXCEPTION 'stagecraft_access_denied' USING ERRCODE='42501';
   END IF;
   RETURN QUERY SELECT 'profile'::text,v_actor,v_actor;
 ELSE
   IF p_write THEN
     SELECT * INTO v_member FROM public.band_members bm WHERE bm.band_id=v_song.band_id
       AND bm.profile_id=v_actor AND coalesce(bm.member_status,'active')='active'
       AND lower(coalesce(bm.role,'')) IN ('founder','leader','co-leader','manager')
       ORDER BY bm.id LIMIT 1 FOR SHARE;
   ELSE
     SELECT * INTO v_member FROM public.band_members bm WHERE bm.band_id=v_song.band_id
       AND bm.profile_id=v_actor AND coalesce(bm.member_status,'active')='active'
       ORDER BY bm.id LIMIT 1;
   END IF;
   IF NOT FOUND THEN RAISE EXCEPTION 'stagecraft_access_denied' USING ERRCODE='42501'; END IF;
   RETURN QUERY SELECT 'band'::text,v_song.band_id,v_actor;
 END IF;
END;
$$;

CREATE FUNCTION stagecraft_private.validate_draft(p_song_id uuid,p_variant text,p_draft jsonb,p_scope_kind text,p_scope_id uuid)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 v_part jsonb;
 v_parts jsonb;
 v_member public.band_members%ROWTYPE;
 v_role text;
 v_kind text;
 v_can_sing boolean;
 v_performer text;
 v_vocal text;
BEGIN
 IF p_variant IS NULL OR p_variant NOT IN ('studio','live','acoustic') OR p_draft IS NULL
 OR octet_length(p_draft::text)>100000 OR jsonb_typeof(p_draft) IS DISTINCT FROM 'object'
 THEN RAISE EXCEPTION 'stagecraft_invalid_draft' USING ERRCODE='22023'; END IF;
 IF (p_draft - ARRAY['variant','plan']) <> '{}'::jsonb
 OR p_draft->>'variant' IS DISTINCT FROM p_variant
 OR jsonb_typeof(p_draft->'plan') IS DISTINCT FROM 'object'
 THEN RAISE EXCEPTION 'stagecraft_invalid_draft' USING ERRCODE='22023'; END IF;
 IF ((p_draft->'plan') - ARRAY['schemaVersion','songId','parts']) <> '{}'::jsonb
 OR p_draft->'plan'->'schemaVersion' IS DISTINCT FROM '1'::jsonb
 OR p_draft->'plan'->>'songId' IS DISTINCT FROM p_song_id::text
 OR jsonb_typeof(p_draft->'plan'->'parts') IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'stagecraft_invalid_draft' USING ERRCODE='22023'; END IF;
 v_parts:=p_draft->'plan'->'parts';
 IF jsonb_array_length(v_parts) NOT BETWEEN 1 AND 100 THEN
   RAISE EXCEPTION 'stagecraft_invalid_parts' USING ERRCODE='22023';
 END IF;
 FOR v_part IN SELECT value FROM jsonb_array_elements(v_parts) LOOP
   IF jsonb_typeof(v_part) IS DISTINCT FROM 'object' THEN
     RAISE EXCEPTION 'stagecraft_invalid_part' USING ERRCODE='22023'; END IF;
   IF (v_part - ARRAY['id','performerId','role','kind']) <> '{}'::jsonb
     OR EXISTS(SELECT 1 FROM unnest(ARRAY['id','performerId','role','kind']) AS k
       WHERE jsonb_typeof(v_part->k) IS DISTINCT FROM 'string'
          OR length(btrim(v_part->>k)) NOT BETWEEN 1 AND 500)
   THEN RAISE EXCEPTION 'stagecraft_invalid_part' USING ERRCODE='22023'; END IF;
   v_role:=stagecraft_private.role_key(v_part->>'role');
   v_performer:=v_part->>'performerId';
   SELECT i.kind,i.can_sing INTO v_kind,v_can_sing FROM stagecraft_private.role_info(v_role) i;
   IF NOT FOUND OR v_kind IS DISTINCT FROM v_part->>'kind' THEN
     RAISE EXCEPTION 'stagecraft_invalid_role' USING ERRCODE='22023'; END IF;
   IF p_scope_kind='profile' THEN
     IF v_performer IS DISTINCT FROM p_scope_id::text THEN
       RAISE EXCEPTION 'stagecraft_invalid_performer' USING ERRCODE='22023'; END IF;
   ELSIF p_scope_kind='band' THEN
     SELECT * INTO v_member FROM public.band_members bm WHERE bm.band_id=p_scope_id
       AND coalesce(bm.member_status,'active')='active'
       AND coalesce(bm.profile_id::text,'member:'||bm.id::text)=v_performer
       ORDER BY bm.id LIMIT 1 FOR SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'stagecraft_invalid_performer' USING ERRCODE='22023'; END IF;
     v_vocal:=stagecraft_private.role_key(v_member.vocal_role);
     IF v_vocal IN ('lead','lead_vocals','vocals','vocal','singing','singer') THEN v_vocal:='lead_vocals';
     ELSIF v_vocal IN ('backing','backing_vocals','backup_vocals','background_vocals','harmony') THEN v_vocal:='backing_vocals';
     ELSE v_vocal:=''; END IF;
     IF NOT EXISTS(SELECT 1 FROM unnest(array_prepend(v_member.instrument_role::text,coalesce(v_member.instrument_roles::text[],ARRAY[]::text[]))) AS r
       WHERE stagecraft_private.role_key(r)=v_role)
       AND v_role<>v_vocal
     THEN RAISE EXCEPTION 'stagecraft_role_not_available' USING ERRCODE='22023'; END IF;
   ELSE RAISE EXCEPTION 'stagecraft_invalid_scope' USING ERRCODE='22023'; END IF;
   IF p_variant<>'studio' AND v_kind='instrument' AND NOT v_can_sing
     AND EXISTS(SELECT 1 FROM jsonb_array_elements(v_parts) x WHERE x->>'performerId'=v_performer AND x->>'kind'='vocal')
   THEN RAISE EXCEPTION 'stagecraft_incompatible_live_vocals' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(v_parts) x GROUP BY x->>'id' HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(v_parts) x GROUP BY x->>'performerId',x->>'kind',stagecraft_private.role_key(x->>'role') HAVING count(*)>1)
 THEN RAISE EXCEPTION 'stagecraft_duplicate_part' USING ERRCODE='22023'; END IF;
 IF p_variant<>'studio' AND EXISTS(SELECT 1 FROM jsonb_array_elements(v_parts) x GROUP BY x->>'performerId',x->>'kind' HAVING count(*)>1)
 THEN RAISE EXCEPTION 'stagecraft_live_role_conflict' USING ERRCODE='22023'; END IF;
END;
$$;

CREATE FUNCTION stagecraft_private.read_arrangement(p_song_id uuid,p_variant text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_scope record; v_result jsonb;
BEGIN
 IF p_variant IS NULL OR p_variant NOT IN ('studio','live','acoustic') THEN RAISE EXCEPTION 'stagecraft_invalid_variant' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT v_scope FROM stagecraft_private.authorized_scope(p_song_id,false);
 SELECT jsonb_build_object('revision',r.revision,'draft',r.draft,'updatedAt',r.created_at)
 INTO v_result FROM stagecraft_private.arrangement_revisions r WHERE r.song_id=p_song_id
 AND r.scope_kind=v_scope.scope_kind AND r.scope_id=v_scope.scope_id AND r.variant=p_variant ORDER BY r.revision DESC LIMIT 1;
 RETURN coalesce(v_result,jsonb_build_object('revision',0,'draft',null,'updatedAt',null));
END;
$$;

CREATE FUNCTION stagecraft_private.save_arrangement(p_song_id uuid,p_variant text,p_expected_revision integer,p_draft jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_scope record; v_revision integer; v_created timestamptz;
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision<0 THEN RAISE EXCEPTION 'stagecraft_invalid_revision' USING ERRCODE='22023'; END IF;
 SELECT * INTO STRICT v_scope FROM stagecraft_private.authorized_scope(p_song_id,true);
 PERFORM stagecraft_private.validate_draft(p_song_id,p_variant,p_draft,v_scope.scope_kind,v_scope.scope_id);
 PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(p_song_id,v_scope.scope_kind,v_scope.scope_id,p_variant)::text,0));
 SELECT coalesce(max(r.revision),0) INTO v_revision FROM stagecraft_private.arrangement_revisions r
 WHERE r.song_id=p_song_id AND r.scope_kind=v_scope.scope_kind AND r.scope_id=v_scope.scope_id AND r.variant=p_variant;
 IF v_revision<>p_expected_revision THEN RAISE EXCEPTION 'stagecraft_revision_conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO stagecraft_private.arrangement_revisions(song_id,scope_kind,scope_id,variant,revision,draft,created_by)
 VALUES(p_song_id,v_scope.scope_kind,v_scope.scope_id,p_variant,v_revision+1,p_draft,v_scope.actor) RETURNING created_at INTO v_created;
 RETURN jsonb_build_object('revision',v_revision+1,'draft',p_draft,'updatedAt',v_created);
END;
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA stagecraft_private FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION stagecraft_private.read_arrangement(uuid,text),stagecraft_private.save_arrangement(uuid,text,integer,jsonb) TO authenticated;

-- Invoker wrappers only; the privileged implementation is in a non-exposed schema.
CREATE FUNCTION public.get_stagecraft_arrangement(p_song_id uuid,p_variant text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT stagecraft_private.read_arrangement(p_song_id,p_variant)
$$;
CREATE FUNCTION public.save_stagecraft_arrangement(p_song_id uuid,p_variant text,p_expected_revision integer,p_draft jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT stagecraft_private.save_arrangement(p_song_id,p_variant,p_expected_revision,p_draft)
$$;
REVOKE ALL ON FUNCTION public.get_stagecraft_arrangement(uuid,text),public.save_stagecraft_arrangement(uuid,text,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_stagecraft_arrangement(uuid,text),public.save_stagecraft_arrangement(uuid,text,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
