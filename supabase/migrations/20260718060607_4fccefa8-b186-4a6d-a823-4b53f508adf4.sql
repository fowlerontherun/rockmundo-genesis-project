DROP FUNCTION IF EXISTS public.admin_festival_catalogue() CASCADE;
DROP FUNCTION IF EXISTS public.festival_edition_settlement_readiness(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.festival_owner_edition_options(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.admin_preview_festival_seed(uuid,text,integer) CASCADE;
DROP FUNCTION IF EXISTS public.admin_preview_legacy_festival_migration(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.festival_staff_candidates(uuid,text) CASCADE;
DROP FUNCTION IF EXISTS public.admin_assign_festival_system_act(uuid,uuid,text,text,text,text,text) CASCADE;
DROP FUNCTION IF EXISTS public.admin_transition_festival_edition(uuid, public.festival_edition_status, text, boolean, jsonb, text) CASCADE;
DROP FUNCTION IF EXISTS public.admin_update_festival_brand(uuid, jsonb, text, text) CASCADE;
DROP FUNCTION IF EXISTS public.admin_create_festival_brand(text, uuid, text, text, text, text, text, uuid, jsonb, text) CASCADE;

CREATE TABLE IF NOT EXISTS public.festival_admin_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  authority text NOT NULL DEFAULT 'platform_admin',
  festival_id uuid REFERENCES public.festivals(id) ON DELETE SET NULL,
  edition_id uuid REFERENCES public.festival_editions(id) ON DELETE SET NULL,
  operation text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  before_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  after_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  reason text,
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT festival_admin_audit_operation_not_blank CHECK (length(trim(operation)) > 0),
  CONSTRAINT festival_admin_audit_reason_for_overrides CHECK (operation NOT LIKE '%override%' OR length(trim(coalesce(reason,''))) > 0)
);
GRANT SELECT, INSERT ON public.festival_admin_audit_events TO authenticated;
GRANT ALL ON public.festival_admin_audit_events TO service_role;
CREATE UNIQUE INDEX IF NOT EXISTS festival_admin_audit_idempotency_idx ON public.festival_admin_audit_events(operation, idempotency_key) WHERE idempotency_key IS NOT NULL;
ALTER TABLE public.festival_admin_audit_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS festival_admin_audit_admin_read ON public.festival_admin_audit_events;
CREATE POLICY festival_admin_audit_admin_read ON public.festival_admin_audit_events FOR SELECT TO authenticated USING (coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false));

CREATE TABLE IF NOT EXISTS public.festival_edition_management_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition_id uuid NOT NULL REFERENCES public.festival_editions(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('delegated_manager','talent_booker','finance_manager','operations_manager','stage_manager','safety_officer')),
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (edition_id, profile_id, role)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.festival_edition_management_roles TO authenticated;
GRANT ALL ON public.festival_edition_management_roles TO service_role;
ALTER TABLE public.festival_edition_management_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS festival_edition_roles_read ON public.festival_edition_management_roles;
CREATE POLICY festival_edition_roles_read ON public.festival_edition_management_roles FOR SELECT TO authenticated USING (profile_id = public.current_profile_id_safe() OR EXISTS (SELECT 1 FROM public.festival_editions e WHERE e.id=edition_id AND public.can_manage_festival_brand(e.festival_id)));

ALTER TABLE public.festival_stages ADD COLUMN IF NOT EXISTS edition_id uuid REFERENCES public.festival_editions(id) ON DELETE CASCADE;
ALTER TABLE public.festival_stage_slots ADD COLUMN IF NOT EXISTS edition_id uuid REFERENCES public.festival_editions(id) ON DELETE CASCADE;
ALTER TABLE public.festival_stage_slots ADD COLUMN IF NOT EXISTS public_status text NOT NULL DEFAULT 'draft';
ALTER TABLE public.festival_stage_slots ADD COLUMN IF NOT EXISTS soundcheck_at timestamptz;
ALTER TABLE public.festival_stage_slots ADD COLUMN IF NOT EXISTS changeover_minutes integer;
ALTER TABLE public.festival_stage_slots ADD COLUMN IF NOT EXISTS headline_eligible boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_festival_stages_edition ON public.festival_stages(edition_id) WHERE edition_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_festival_stage_slots_edition ON public.festival_stage_slots(edition_id) WHERE edition_id IS NOT NULL;

ALTER TABLE IF EXISTS public.festival_staff ADD COLUMN IF NOT EXISTS edition_id uuid REFERENCES public.festival_editions(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.festival_permits ADD COLUMN IF NOT EXISTS edition_id uuid REFERENCES public.festival_editions(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.festival_insurance_policies ADD COLUMN IF NOT EXISTS edition_id uuid REFERENCES public.festival_editions(id) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.festival_expense_ledger ADD COLUMN IF NOT EXISTS edition_id uuid REFERENCES public.festival_editions(id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION public.admin_create_festival_brand(
  p_name text, p_home_city_id uuid DEFAULT NULL, p_description text DEFAULT NULL, p_genre_identity text DEFAULT NULL,
  p_scale text DEFAULT NULL, p_brand_type text DEFAULT 'recurring', p_recurring_policy text DEFAULT 'annual',
  p_owner_profile_id uuid DEFAULT NULL, p_public_metadata jsonb DEFAULT '{}'::jsonb, p_idempotency_key text DEFAULT NULL
) RETURNS public.festivals LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_actor uuid:=public.current_profile_id_safe(); v_existing public.festivals%ROWTYPE; v_new public.festivals%ROWTYPE;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false) THEN RAISE EXCEPTION 'Admin authority required'; END IF;
  IF nullif(trim(p_name),'') IS NULL THEN RAISE EXCEPTION 'Festival brand name is required'; END IF;
  IF p_idempotency_key IS NOT NULL THEN SELECT * INTO v_existing FROM public.festivals WHERE public_metadata->>'admin_brand_idempotency_key'=p_idempotency_key LIMIT 1; IF FOUND THEN RETURN v_existing; END IF; END IF;
  INSERT INTO public.festivals(name, description, city_id, genre, scale, owner_profile_id, status, public_metadata)
  VALUES (p_name, p_description, p_home_city_id, p_genre_identity, p_scale, p_owner_profile_id, 'planning', coalesce(p_public_metadata,'{}'::jsonb) || jsonb_build_object('brand_type',p_brand_type,'recurring_policy',p_recurring_policy,'admin_brand_idempotency_key',p_idempotency_key)) RETURNING * INTO v_new;
  INSERT INTO public.festival_admin_audit_events(actor_profile_id, festival_id, operation, target_type, target_id, after_snapshot, reason, idempotency_key)
  VALUES (v_actor, v_new.id, 'brand_created', 'festival_brand', v_new.id, to_jsonb(v_new), 'admin canonical brand creation', p_idempotency_key);
  RETURN v_new;
END $fn$;

CREATE OR REPLACE FUNCTION public.admin_update_festival_brand(p_festival_id uuid, p_patch jsonb, p_reason text DEFAULT NULL, p_idempotency_key text DEFAULT NULL)
RETURNS public.festivals LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_old public.festivals%ROWTYPE; v_new public.festivals%ROWTYPE;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false) THEN RAISE EXCEPTION 'Admin authority required'; END IF;
  IF p_patch ?| array['start_date','end_date','ticket_price_low','ticket_price_high','expected_attendance','status'] THEN RAISE EXCEPTION 'Occurrence fields must be edited on festival_editions'; END IF;
  SELECT * INTO v_old FROM public.festivals WHERE id=p_festival_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Festival brand not found'; END IF;
  UPDATE public.festivals SET name=coalesce(p_patch->>'name',name), description=coalesce(p_patch->>'description',description), city_id=coalesce((p_patch->>'city_id')::uuid,city_id), genre=coalesce(p_patch->>'genre',genre), scale=coalesce(p_patch->>'scale',scale), public_metadata=public_metadata || coalesce(p_patch->'public_metadata','{}'::jsonb), updated_at=now() WHERE id=p_festival_id RETURNING * INTO v_new;
  INSERT INTO public.festival_admin_audit_events(actor_profile_id, festival_id, operation, target_type, target_id, before_snapshot, after_snapshot, reason, idempotency_key) VALUES (public.current_profile_id_safe(), p_festival_id, 'brand_updated', 'festival_brand', p_festival_id, to_jsonb(v_old), to_jsonb(v_new), p_reason, p_idempotency_key);
  RETURN v_new;
END $fn$;

CREATE OR REPLACE FUNCTION public.admin_transition_festival_edition(p_edition_id uuid, p_target_status public.festival_edition_status, p_reason text, p_override boolean DEFAULT false, p_metadata jsonb DEFAULT '{}'::jsonb, p_idempotency_key text DEFAULT NULL)
RETURNS public.festival_editions LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_old public.festival_editions%ROWTYPE; v_new public.festival_editions%ROWTYPE;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false) THEN RAISE EXCEPTION 'Admin authority required'; END IF;
  IF nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'Lifecycle administration requires a reason'; END IF;
  SELECT * INTO v_old FROM public.festival_editions WHERE id=p_edition_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Festival edition not found'; END IF;
  IF p_override THEN
    UPDATE public.festival_editions SET status=p_target_status, lifecycle_metadata=lifecycle_metadata || jsonb_build_object('last_admin_override_reason',p_reason), updated_at=now() WHERE id=p_edition_id RETURNING * INTO v_new;
    INSERT INTO public.festival_edition_lifecycle_events(edition_id,from_status,to_status,actor_profile_id,reason,metadata,idempotency_key) VALUES (p_edition_id,v_old.status,p_target_status,public.current_profile_id_safe(),p_reason,coalesce(p_metadata,'{}') || jsonb_build_object('admin_override',true),p_idempotency_key);
  ELSE
    v_new := public.transition_festival_edition(p_edition_id,p_target_status,p_reason,p_metadata,p_idempotency_key);
  END IF;
  INSERT INTO public.festival_admin_audit_events(actor_profile_id, festival_id, edition_id, operation, target_type, target_id, before_snapshot, after_snapshot, reason, idempotency_key) VALUES (public.current_profile_id_safe(), v_old.festival_id, p_edition_id, CASE WHEN p_override THEN 'lifecycle_override' ELSE 'lifecycle_transition' END, 'festival_edition', p_edition_id, to_jsonb(v_old), to_jsonb(v_new), p_reason, p_idempotency_key);
  RETURN v_new;
END $fn$;

CREATE OR REPLACE FUNCTION public.admin_festival_catalogue()
RETURNS TABLE (
  festival_id uuid, brand_name text, owner_name text, city_name text, current_edition_id uuid, current_edition_title text,
  next_edition_id uuid, completed_edition_id uuid, edition_count bigint, lifecycle_state public.festival_edition_status,
  stage_count bigint, active_contract_count bigint, performance_session_count bigint, outcome_count bigint, attendance integer,
  currency_code text, projected_finance_cents bigint, actual_finance_cents bigint, legacy_mappings bigint, operational_readiness text, data_health_warnings jsonb
) LANGUAGE sql SECURITY DEFINER SET search_path=public AS $fn$
  WITH edition_rollup AS (
    SELECT e.festival_id,
      count(*) edition_count,
      (array_agg(e.id ORDER BY CASE WHEN e.status IN ('live','setup','on_sale','announced','booking','applications_open','planning') THEN 0 ELSE 1 END, e.start_at NULLS LAST))[1] current_edition_id,
      (array_agg(e.title ORDER BY CASE WHEN e.status IN ('live','setup','on_sale','announced','booking','applications_open','planning') THEN 0 ELSE 1 END, e.start_at NULLS LAST))[1] current_edition_title,
      (array_agg(e.id ORDER BY e.start_at NULLS LAST) FILTER (WHERE e.start_at >= now() AND e.status NOT IN ('cancelled','abandoned')))[1] next_edition_id,
      (array_agg(e.id ORDER BY e.completed_at DESC NULLS LAST, e.end_at DESC NULLS LAST) FILTER (WHERE e.status='completed'))[1] completed_edition_id,
      (array_agg(e.status ORDER BY CASE WHEN e.status IN ('live','setup','on_sale','announced','booking','applications_open','planning') THEN 0 ELSE 1 END, e.start_at NULLS LAST))[1] lifecycle_state,
      (array_agg(e.expected_attendance ORDER BY e.start_at DESC NULLS LAST))[1] attendance,
      (array_agg(e.currency_code ORDER BY e.start_at DESC NULLS LAST))[1] currency_code
    FROM public.festival_editions e GROUP BY e.festival_id
  ), counts AS (
    SELECT f.id festival_id,
      (SELECT count(*) FROM public.festival_stages st JOIN public.festival_editions e ON e.id=st.edition_id WHERE e.festival_id=f.id) stage_count,
      (SELECT count(*) FROM public.festival_contracts c WHERE c.festival_id=f.id AND c.status IN ('awaiting_signatures','active','amendment_required')) active_contract_count,
      (SELECT count(*) FROM public.festival_performance_sessions s WHERE s.festival_id=f.id) performance_session_count,
      (SELECT count(*) FROM public.festival_performance_outcomes o JOIN public.festival_editions e ON e.id=o.edition_id WHERE e.festival_id=f.id) outcome_count,
      (SELECT count(*) FROM public.festival_legacy_mappings m JOIN public.festival_editions e ON e.id=m.edition_id WHERE e.festival_id=f.id) legacy_mappings
    FROM public.festivals f
  )
  SELECT f.id, f.name, p.display_name, c.name, er.current_edition_id, er.current_edition_title, er.next_edition_id, er.completed_edition_id,
    coalesce(er.edition_count,0), er.lifecycle_state, coalesce(ct.stage_count,0), coalesce(ct.active_contract_count,0), coalesce(ct.performance_session_count,0), coalesce(ct.outcome_count,0), er.attendance, coalesce(er.currency_code,'USD'), 0::bigint, 0::bigint, coalesce(ct.legacy_mappings,0),
    CASE WHEN coalesce(er.edition_count,0)=0 THEN 'missing_edition' WHEN coalesce(ct.stage_count,0)=0 THEN 'needs_stages' WHEN coalesce(ct.active_contract_count,0)=0 THEN 'needs_contracts' ELSE 'ready' END,
    jsonb_strip_nulls(jsonb_build_array(
      CASE WHEN coalesce(er.edition_count,0)=0 THEN jsonb_build_object('code','brand_without_edition','severity','blocker','message','Brand has no canonical edition') END,
      CASE WHEN er.current_edition_id IS NOT NULL AND coalesce(ct.stage_count,0)=0 THEN jsonb_build_object('code','edition_without_stages','severity','warning','message','Selected edition has no edition-scoped stages') END,
      CASE WHEN coalesce(ct.legacy_mappings,0)>1 THEN jsonb_build_object('code','duplicate_legacy_mapping','severity','warning','message','Multiple legacy mappings need review') END
    ))
  FROM public.festivals f LEFT JOIN public.profiles p ON p.id=f.owner_profile_id LEFT JOIN public.cities c ON c.id=f.city_id LEFT JOIN edition_rollup er ON er.festival_id=f.id LEFT JOIN counts ct ON ct.festival_id=f.id
  WHERE coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false);
$fn$;
GRANT EXECUTE ON FUNCTION public.admin_festival_catalogue() TO authenticated;

CREATE OR REPLACE FUNCTION public.festival_owner_edition_options(p_festival_id uuid)
RETURNS TABLE(id uuid, festival_id uuid, title text, edition_number integer, status public.festival_edition_status, start_at timestamptz, end_at timestamptz, city_name text, currency_code text)
LANGUAGE sql SECURITY DEFINER SET search_path=public AS $fn$
  SELECT e.id,e.festival_id,e.title,e.edition_number,e.status,e.start_at,e.end_at,c.name,e.currency_code FROM public.festival_editions e LEFT JOIN public.cities c ON c.id=e.city_id WHERE e.festival_id=p_festival_id AND (public.can_manage_festival_brand(e.festival_id) OR EXISTS (SELECT 1 FROM public.festival_edition_management_roles r WHERE r.edition_id=e.id AND r.profile_id=public.current_profile_id_safe() AND r.status='active' AND (r.ends_at IS NULL OR r.ends_at>now()))) ORDER BY e.start_at DESC NULLS LAST, e.edition_number DESC;
$fn$;
GRANT EXECUTE ON FUNCTION public.festival_owner_edition_options(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.festival_edition_settlement_readiness(p_edition_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_lifecycle text; v_completed bigint; v_missing bigint; v_invalid bigint; v_unsettled bigint; v_pending bigint := 0;
BEGIN
  SELECT status::text INTO v_lifecycle FROM public.festival_editions WHERE id=p_edition_id;
  SELECT count(*) INTO v_completed FROM public.festival_performance_sessions s WHERE s.edition_id=p_edition_id AND s.status='completed';
  SELECT count(*) INTO v_missing FROM public.festival_performance_sessions s LEFT JOIN public.festival_performance_outcomes o ON o.session_id=s.id WHERE s.edition_id=p_edition_id AND s.status='completed' AND o.id IS NULL;
  SELECT count(*) INTO v_invalid FROM public.festival_performance_outcomes o WHERE o.edition_id=p_edition_id AND o.invalidated_at IS NOT NULL;
  SELECT count(*) INTO v_unsettled FROM public.festival_contracts c WHERE c.edition_id=p_edition_id AND c.status IN ('active','awaiting_signatures');
  IF to_regclass('public.festival_pending_career_effects') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.festival_pending_career_effects pe WHERE pe.edition_id=$1 AND pe.status=''pending''' INTO v_pending USING p_edition_id;
  END IF;
  RETURN jsonb_build_object('lifecycle_state',v_lifecycle,'completed_sessions',v_completed,'missing_outcomes',v_missing,'invalidated_outcomes',v_invalid,'unsettled_contracts',v_unsettled,'unresolved_incidents',0,'attendance_finalised',v_lifecycle IN ('settling','completed'),'ledger_readiness','deferred','permit_insurance_issues',0,'pending_effects',v_pending,'blockers',jsonb_build_array(CASE WHEN v_lifecycle NOT IN ('settling','completed') THEN 'edition_not_in_settlement_state' END, CASE WHEN v_missing>0 THEN 'missing_outcomes' END),'warnings',jsonb_build_array(CASE WHEN v_unsettled>0 THEN 'contracts_waiting_for_next_pr_settlement' END),'ready_for_settlement', v_lifecycle IN ('settling','completed') AND v_missing=0 AND v_invalid=0);
END $fn$;
GRANT EXECUTE ON FUNCTION public.festival_edition_settlement_readiness(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.prevent_direct_festival_slot_assignment()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $fn$
BEGIN
  IF TG_OP='UPDATE' AND NEW.band_id IS DISTINCT FROM OLD.band_id AND NEW.band_id IS NOT NULL AND NEW.canonical_contract_id IS NULL THEN
    RAISE EXCEPTION 'Bands can only be assigned to festival slots through canonical contracts or audited system-act assignment';
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS tg_prevent_direct_festival_slot_assignment ON public.festival_stage_slots;
CREATE TRIGGER tg_prevent_direct_festival_slot_assignment BEFORE UPDATE OF band_id ON public.festival_stage_slots FOR EACH ROW EXECUTE FUNCTION public.prevent_direct_festival_slot_assignment();

CREATE OR REPLACE FUNCTION public.admin_assign_festival_system_act(p_edition_id uuid, p_slot_id uuid, p_system_act_type text, p_genre text, p_quality_tier text, p_reason text, p_idempotency_key text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE v_slot public.festival_stage_slots%ROWTYPE; v_name text;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false) THEN RAISE EXCEPTION 'Admin authority required'; END IF;
  IF nullif(trim(p_reason),'') IS NULL THEN RAISE EXCEPTION 'Emergency/system act assignment requires a reason'; END IF;
  SELECT * INTO v_slot FROM public.festival_stage_slots WHERE id=p_slot_id AND edition_id=p_edition_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Edition slot not found'; END IF;
  v_name := initcap(replace(p_system_act_type,'_',' ')) || ' ' || substr(md5(p_edition_id::text || p_slot_id::text || coalesce(p_idempotency_key,'')),1,6);
  UPDATE public.festival_stage_slots SET is_npc_dj=true,npc_dj_genre=p_genre,npc_dj_quality=CASE p_quality_tier WHEN 'headline' THEN 85 WHEN 'strong' THEN 70 WHEN 'local' THEN 55 ELSE 45 END,npc_dj_name=v_name,status='confirmed',public_status='announced' WHERE id=p_slot_id RETURNING * INTO v_slot;
  INSERT INTO public.festival_admin_audit_events(actor_profile_id, festival_id, edition_id, operation, target_type, target_id, after_snapshot, reason, idempotency_key) VALUES (public.current_profile_id_safe(), (SELECT festival_id FROM public.festival_editions WHERE id=p_edition_id), p_edition_id, 'system_act_assigned', 'festival_stage_slot', p_slot_id, to_jsonb(v_slot), p_reason, p_idempotency_key);
  RETURN jsonb_build_object('slot_id',p_slot_id,'system_act_name',v_name,'quality_tier',p_quality_tier);
END $fn$;

CREATE OR REPLACE FUNCTION public.festival_staff_candidates(p_edition_id uuid, p_role text)
RETURNS TABLE(candidate_id text, name text, role text, skill integer, reliability integer, wage_cents bigint, availability text, prior_festival_experience integer, conflicts jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path=public AS $fn$
  SELECT 'candidate-' || substr(md5(p_edition_id::text || p_role || gs::text),1,12),
    initcap(replace(p_role,'_',' ')) || ' Candidate ' || gs,
    p_role,
    50 + ((abs(hashtext(p_edition_id::text || p_role || gs::text)) % 40)),
    55 + ((abs(hashtext('rel' || p_edition_id::text || gs::text)) % 35)),
    (150000 + ((abs(hashtext('wage' || p_role || gs::text)) % 250000)))::bigint,
    'available',
    (abs(hashtext('exp' || p_role || gs::text)) % 8),
    '[]'::jsonb
  FROM generate_series(1,5) gs;
$fn$;
GRANT EXECUTE ON FUNCTION public.festival_staff_candidates(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_preview_festival_seed(p_country_id uuid DEFAULT NULL, p_strategy text DEFAULT 'balanced', p_year integer DEFAULT extract(year from now())::integer)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $fn$
  SELECT jsonb_agg(jsonb_build_object('city_id',c.id,'city',c.name,'festival_name',c.name || ' Festival','scale',CASE WHEN coalesce(c.population,0)>1000000 THEN 'major' WHEN coalesce(c.population,0)>300000 THEN 'large' ELSE 'medium' END,'genre','mixed','dates',jsonb_build_object('start',make_date(p_year,6,1),'end',make_date(p_year,6,3)),'capacity',LEAST(GREATEST(coalesce(c.population,100000)/20,5000),75000),'ticket_range',jsonb_build_object('currency','USD','low_cents',3500,'high_cents',15000),'rationale','Canonical seed preview only; apply RPC performs writes','conflict_warnings','[]'::jsonb)) FROM public.cities c WHERE NOT EXISTS (SELECT 1 FROM public.festivals f WHERE f.city_id=c.id) LIMIT 25;
$fn$;
GRANT EXECUTE ON FUNCTION public.admin_preview_festival_seed(uuid,text,integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_preview_legacy_festival_migration(p_game_event_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $fn$
  SELECT jsonb_build_object('source_event',to_jsonb(ge),'participants',(SELECT coalesce(jsonb_agg(to_jsonb(fp)),'[]'::jsonb) FROM public.festival_participants fp WHERE fp.event_id=ge.id),'proposed_brand',ge.title,'conflicts','[]'::jsonb,'mutates_data',false) FROM public.game_events ge WHERE ge.id=p_game_event_id AND ge.event_type='festival';
$fn$;
GRANT EXECUTE ON FUNCTION public.admin_preview_legacy_festival_migration(uuid) TO authenticated;

-- Fresh replay only: install deferred Phase 1 creation and forward hardening
-- after canonical edition, stage and admin infrastructure. Existing installations
-- with the request ledger must not replay historical function definitions.
DO $phase1_deferred_replay$
BEGIN
  IF to_regclass('public.admin_festival_creation_requests') IS NOT NULL THEN
    RETURN;
  END IF;
-- BEGIN DEFERRED ORIGINAL
-- Phase 1 canonical festival admin creation workflow.
-- Creates server-authorised, idempotent aggregate operations without writing legacy game_events rows.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

UPDATE public.festival_stages st
SET festival_id = e.festival_id
FROM public.festival_editions e
WHERE st.edition_id = e.id AND st.festival_id IS NULL;

ALTER TABLE public.festival_stages ALTER COLUMN festival_id SET NOT NULL;

CREATE OR REPLACE FUNCTION public.tg_festival_stage_edition_consistency()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE v_festival uuid;
BEGIN
  IF NEW.edition_id IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_EDITION_REQUIRED'; END IF;
  SELECT festival_id INTO v_festival FROM public.festival_editions WHERE id = NEW.edition_id;
  IF v_festival IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_EDITION_INVALID'; END IF;
  NEW.festival_id := v_festival;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tg_festival_stage_edition_consistency ON public.festival_stages;
CREATE TRIGGER tg_festival_stage_edition_consistency BEFORE INSERT OR UPDATE OF edition_id, festival_id ON public.festival_stages FOR EACH ROW EXECUTE FUNCTION public.tg_festival_stage_edition_consistency();

CREATE TABLE IF NOT EXISTS public.admin_festival_creation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  operation text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  festival_id uuid NOT NULL REFERENCES public.festivals(id) ON DELETE CASCADE,
  edition_id uuid NOT NULL REFERENCES public.festival_editions(id) ON DELETE CASCADE,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (length(trim(idempotency_key)) > 0)
);
ALTER TABLE public.admin_festival_creation_requests ADD COLUMN IF NOT EXISTS actor_user_id uuid;
UPDATE public.admin_festival_creation_requests SET actor_user_id = coalesce(actor_user_id, auth.uid()) WHERE actor_user_id IS NULL;
ALTER TABLE public.admin_festival_creation_requests ALTER COLUMN actor_user_id SET NOT NULL;
ALTER TABLE public.admin_festival_creation_requests DROP CONSTRAINT IF EXISTS admin_festival_creation_requests_actor_profile_id_operation_idemp_key;
DROP INDEX IF EXISTS admin_festival_creation_requests_actor_profile_id_operation_idempo_key;
CREATE UNIQUE INDEX IF NOT EXISTS admin_festival_creation_requests_actor_user_operation_key ON public.admin_festival_creation_requests(actor_user_id, operation, idempotency_key);
ALTER TABLE public.admin_festival_creation_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_festival_creation_requests_admin_read ON public.admin_festival_creation_requests;
CREATE POLICY admin_festival_creation_requests_admin_read ON public.admin_festival_creation_requests FOR SELECT TO authenticated USING (coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false));

CREATE OR REPLACE FUNCTION public.festival_creation_request_hash(p_payload jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
  SELECT encode(digest(jsonb_build_object(
    'mode', p_payload->>'mode',
    'existingFestivalId', p_payload->>'existingFestivalId',
    'identity', coalesce(p_payload->'identity','{}'::jsonb) - 'imagePreviewUrl',
    'edition', coalesce(p_payload->'edition','{}'::jsonb) - 'editionNumber',
    'location', coalesce(p_payload->'location','{}'::jsonb),
    'stages', coalesce(p_payload->'stages','[]'::jsonb),
    'commercial', coalesce(p_payload->'commercial','{}'::jsonb)
  )::text, 'sha256'), 'hex')
$$;

CREATE OR REPLACE FUNCTION public.admin_festival_reference_data()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT jsonb_build_object(
  'festivalTypes', jsonb_build_array('recurring','touring','one_off','community','showcase'),
  'genres', (SELECT coalesce(jsonb_agg(DISTINCT genre ORDER BY genre),'[]') FROM bands WHERE genre IS NOT NULL),
  'currencies', jsonb_build_array('USD','EUR','GBP'),
  'countries', (SELECT coalesce(jsonb_agg(DISTINCT jsonb_build_object('code', coalesce(country,'Unknown'), 'name', coalesce(country,'Unknown'))),'[]') FROM cities),
  'cities', (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'country',country,'timezone',coalesce(timezone,'UTC'),'currencyCode', CASE WHEN country IN ('United Kingdom','UK') THEN 'GBP' WHEN country IN ('France','Germany','Spain','Italy','Netherlands') THEN 'EUR' ELSE 'USD' END) ORDER BY country,name),'[]') FROM cities),
  'venues', (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'cityId',city_id,'capacity',capacity) ORDER BY name),'[]') FROM venues),
  'stageTypes', jsonb_build_array('main','second','tent','club','acoustic','experimental'),
  'weatherOptions', jsonb_build_array('open_air','covered','indoor'),
  'soundOptions', jsonb_build_array('basic','standard','premium','festival_grade'),
  'lightingOptions', jsonb_build_array('basic','standard','premium','festival_grade'),
  'commercialDefaults', jsonb_build_object('currencyCode','USD','minimumTicketPriceCents',0,'maximumTicketPriceCents',10000,'defaultTicketPriceCents',2500)
)
$$;
GRANT EXECUTE ON FUNCTION public.admin_festival_reference_data() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_festival_edition_lifecycle_options(p_edition_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE v_status public.festival_edition_status; v_targets public.festival_edition_status[] := ARRAY['concept','planning','applications_open','booking','announced','on_sale','setup','live','settling','completed','postponed','cancelled','abandoned']::public.festival_edition_status[];
BEGIN
  SELECT status INTO v_status FROM public.festival_editions WHERE id=p_edition_id;
  IF v_status IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_EDITION_INVALID'; END IF;
  RETURN jsonb_build_object('editionId',p_edition_id,'currentState',v_status,'transitions',(SELECT jsonb_agg(jsonb_build_object('targetState',t,'available',public.validate_festival_edition_transition(v_status,t) AND t<>v_status,'blockers',CASE WHEN public.validate_festival_edition_transition(v_status,t) AND t<>v_status THEN '[]'::jsonb ELSE jsonb_build_array('Transition is not valid from current state') END,'warnings','[]'::jsonb,'adminOverrideAllowed',t IN ('postponed','cancelled','abandoned'),'reasonRequired',t IN ('postponed','cancelled','abandoned'),'confirmationRequired',t IN ('live','postponed','cancelled','abandoned'),'severity',CASE WHEN t IN ('cancelled','abandoned') THEN 'destructive' WHEN t IN ('live','postponed') THEN 'warning' ELSE 'standard' END,'explanation','Server-projected lifecycle rule')) FROM unnest(v_targets) t));
END $$;
GRANT EXECUTE ON FUNCTION public.admin_festival_edition_lifecycle_options(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_create_festival_edition_with_setup(p_festival_id uuid, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_actor_user uuid := auth.uid(); v_actor uuid := public.current_profile_id_safe();
  v_key text := coalesce(p_payload->>'idempotencyKey', p_payload->>'idempotency_key');
  v_hash text := public.festival_creation_request_hash(p_payload);
  v_existing public.admin_festival_creation_requests%ROWTYPE; v_festival public.festivals%ROWTYPE; v_edition public.festival_editions%ROWTYPE;
  v_stage jsonb; v_stage_ids uuid[] := ARRAY[]::uuid[]; v_stage_id uuid; v_stage_number integer := 0;
  v_location jsonb := coalesce(p_payload->'location','{}'::jsonb); v_edition_payload jsonb := coalesce(p_payload->'edition','{}'::jsonb); v_commercial jsonb := coalesce(p_payload->'commercial','{}'::jsonb);
  v_result jsonb; v_start timestamptz := nullif(v_edition_payload->>'startAt','')::timestamptz; v_end timestamptz := nullif(v_edition_payload->>'endAt','')::timestamptz; v_app_open timestamptz := nullif(v_edition_payload->>'applicationsOpenAt','')::timestamptz; v_app_close timestamptz := nullif(v_edition_payload->>'applicationsCloseAt','')::timestamptz; v_booking timestamptz := nullif(v_edition_payload->>'bookingDeadlineAt','')::timestamptz;
  v_city uuid := nullif(v_location->>'cityId','')::uuid; v_venue uuid := nullif(v_location->>'venueId','')::uuid; v_capacity integer := coalesce((v_location->>'capacity')::integer,0); v_min bigint := coalesce((v_location->>'minTicketPriceCents')::bigint,0); v_max bigint := coalesce((v_location->>'maxTicketPriceCents')::bigint,0); v_default bigint := coalesce((v_location->>'defaultTicketPriceCents')::bigint,v_min); v_next int;
BEGIN
  IF v_actor_user IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  IF NOT coalesce(public.has_role(v_actor_user,'admin'::public.app_role), false) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  IF nullif(trim(v_key),'') IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_actor_user::text || ':admin_create_festival_edition_with_setup:' || v_key, 0));
  SELECT * INTO v_existing FROM public.admin_festival_creation_requests WHERE actor_user_id=v_actor_user AND operation='admin_create_festival_edition_with_setup' AND idempotency_key=v_key FOR UPDATE;
  IF FOUND THEN IF v_existing.request_hash <> v_hash THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_CONFLICT'; END IF; RETURN v_existing.result || jsonb_build_object('created', false); END IF;
  SELECT * INTO v_festival FROM public.festivals WHERE id=p_festival_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'FESTIVAL_CREATE_FESTIVAL_INVALID'; END IF;
  IF v_start IS NULL OR v_end IS NULL OR v_end <= v_start OR v_start < now() OR v_app_open IS NULL OR v_app_close IS NULL OR v_app_close < v_app_open OR v_app_close >= v_start OR (v_booking IS NOT NULL AND (v_booking < v_app_close OR v_booking > v_start)) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_INVALID_DATE'; END IF;
  IF v_city IS NULL OR NOT EXISTS (SELECT 1 FROM public.cities WHERE id=v_city) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CITY_INVALID'; END IF;
  IF v_venue IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.venues WHERE id=v_venue AND city_id=v_city) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_VENUE_INVALID'; END IF;
  IF coalesce(v_edition_payload->>'timezone','') NOT IN (SELECT name FROM pg_timezone_names) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_TIMEZONE_INVALID'; END IF;
  IF coalesce(v_edition_payload->>'currencyCode','') NOT IN ('USD','EUR','GBP') THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CURRENCY_INVALID'; END IF;
  IF v_capacity <= 0 OR v_min < 0 OR v_max < v_min OR v_default < v_min OR v_default > v_max THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CAPACITY_OR_PRICE_INVALID'; END IF;
  IF v_venue IS NOT NULL AND EXISTS (SELECT 1 FROM public.venues WHERE id=v_venue AND capacity IS NOT NULL AND v_capacity > capacity) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CAPACITY_EXCEEDED'; END IF;
  IF jsonb_array_length(coalesce(p_payload->'stages','[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_REQUIRED'; END IF;
  IF coalesce((v_commercial->>'operatingBudgetCents')::bigint,0) < 0 OR coalesce((v_commercial->>'performerBudgetCents')::bigint,0) < 0 OR coalesce((v_commercial->>'staffingBudgetCents')::bigint,0) < 0 OR coalesce((v_commercial->>'marketingBudgetCents')::bigint,0) < 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_BUDGET_INVALID'; END IF;
  SELECT coalesce(max(edition_number),0)+1 INTO v_next FROM public.festival_editions WHERE festival_id=p_festival_id;
  INSERT INTO public.festival_editions(festival_id, edition_number, edition_year, title, description, city_id, venue_id, start_at, end_at, timezone, expected_attendance, capacity, minimum_ticket_price_cents, maximum_ticket_price_cents, currency_code, budget_cents, status, public_metadata, created_by, legacy_metadata)
  VALUES (p_festival_id, v_next, extract(year from v_start)::int, coalesce(nullif(v_edition_payload->>'title',''), v_festival.name || ' Edition ' || v_next), nullif(v_edition_payload->>'description',''), v_city, v_venue, v_start, v_end, v_edition_payload->>'timezone', coalesce((v_commercial->>'estimatedAttendance')::integer, v_capacity), v_capacity, v_min, v_max, v_edition_payload->>'currencyCode', coalesce((v_commercial->>'operatingBudgetCents')::bigint,0), 'planning', jsonb_build_object('applications_open_at',v_app_open,'applications_close_at',v_app_close,'booking_deadline_at',v_booking,'site_name',v_location->>'siteName','default_ticket_price_cents',v_default,'commercial',v_commercial), v_actor, jsonb_build_object('source','admin_creation_wizard')) RETURNING * INTO v_edition;
  INSERT INTO public.festival_edition_lifecycle_events(edition_id, from_status, to_status, actor_profile_id, reason, metadata, idempotency_key) VALUES (v_edition.id, NULL, v_edition.status, v_actor, 'admin_edition_created', jsonb_build_object('source','admin_creation_wizard'), v_key || ':lifecycle');
  FOR v_stage IN SELECT * FROM jsonb_array_elements(p_payload->'stages') LOOP
    IF nullif(trim(v_stage->>'name'),'') IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_INVALID'; END IF;
    IF EXISTS (SELECT 1 FROM public.festival_stages WHERE edition_id=v_edition.id AND lower(trim(stage_name))=lower(trim(v_stage->>'name')) AND archived_at IS NULL) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_DUPLICATE'; END IF;
    IF coalesce(v_stage->>'type','main') NOT IN ('main','second','tent','club','acoustic','experimental') THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_TYPE_INVALID'; END IF;
    IF coalesce((v_stage->>'capacity')::integer,0) <= 0 OR coalesce((v_stage->>'capacity')::integer,0) > v_capacity THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_CAPACITY_INVALID'; END IF;
    IF coalesce((v_stage->>'changeoverMinutes')::integer,30) < 5 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_CHANGEOVER_INVALID'; END IF;
    v_stage_number := v_stage_number + 1;
    INSERT INTO public.festival_stages(festival_id, edition_id, stage_name, stage_number, capacity, stage_type, sound_capability, lighting_capability, weather_protection, default_changeover_minutes, curfew_time, public_metadata, idempotency_key)
    VALUES (p_festival_id, v_edition.id, trim(v_stage->>'name'), v_stage_number, (v_stage->>'capacity')::integer, coalesce(v_stage->>'type','main'), v_stage->>'soundCapability', v_stage->>'lightingCapability', v_stage->>'weatherProtection', coalesce((v_stage->>'changeoverMinutes')::integer,30), nullif(v_stage->>'curfew','')::time, jsonb_build_object('created_from','admin_creation_wizard'), v_key || ':stage:' || v_stage_number) RETURNING id INTO v_stage_id;
    v_stage_ids := array_append(v_stage_ids, v_stage_id);
  END LOOP;
  PERFORM public.festival_audit(v_edition.id,'edition_setup_created','festival_edition',v_edition.id,'{}',to_jsonb(v_edition),'admin festival creation wizard',v_key || ':audit');
  v_result := jsonb_build_object('festival_id',p_festival_id,'edition_id',v_edition.id,'stage_ids',to_jsonb(v_stage_ids),'lifecycle_status',v_edition.status,'public_route','/festivals/' || p_festival_id,'management_route','/festivals/' || p_festival_id || '/manage/editions/' || v_edition.id,'created',true);
  INSERT INTO public.admin_festival_creation_requests(actor_user_id,actor_profile_id,operation,idempotency_key,request_hash,festival_id,edition_id,result) VALUES (v_actor_user,v_actor,'admin_create_festival_edition_with_setup',v_key,v_hash,p_festival_id,v_edition.id,v_result);
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_create_festival_with_first_edition(p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_actor_user uuid := auth.uid(); v_actor uuid := public.current_profile_id_safe(); v_key text := coalesce(p_payload->>'idempotencyKey', p_payload->>'idempotency_key'); v_hash text := public.festival_creation_request_hash(p_payload); v_existing public.admin_festival_creation_requests%ROWTYPE; v_identity jsonb := coalesce(p_payload->'identity','{}'::jsonb); v_location jsonb := coalesce(p_payload->'location','{}'::jsonb); v_festival public.festivals%ROWTYPE; v_result jsonb; v_name text := trim(coalesce(v_identity->>'name',''));
BEGIN
  IF v_actor_user IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  IF NOT coalesce(public.has_role(v_actor_user,'admin'::public.app_role), false) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  IF nullif(trim(v_key),'') IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_actor_user::text || ':admin_create_festival_with_first_edition:' || v_key, 0));
  SELECT * INTO v_existing FROM public.admin_festival_creation_requests WHERE actor_user_id=v_actor_user AND operation='admin_create_festival_with_first_edition' AND idempotency_key=v_key FOR UPDATE;
  IF FOUND THEN IF v_existing.request_hash <> v_hash THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_CONFLICT'; END IF; RETURN v_existing.result || jsonb_build_object('created', false); END IF;
  IF length(v_name) < 3 OR length(v_name) > 120 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_NAME_INVALID'; END IF;
  IF length(coalesce(v_identity->>'shortDescription','')) > 240 OR length(coalesce(v_identity->>'fullDescription','')) > 5000 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_DESCRIPTION_INVALID'; END IF;
  IF coalesce(v_identity->>'festivalType','') NOT IN ('recurring','touring','one_off','community','showcase') THEN RAISE EXCEPTION 'FESTIVAL_CREATE_TYPE_INVALID'; END IF;
  IF jsonb_array_length(coalesce(v_identity->'primaryGenres','[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_GENRE_INVALID'; END IF;
  INSERT INTO public.festivals(name, description, city_id, genre, scale, owner_profile_id, status, public_metadata)
  VALUES (v_name, coalesce(nullif(v_identity->>'fullDescription',''), v_identity->>'shortDescription'), nullif(v_location->>'cityId','')::uuid, (v_identity->'primaryGenres')->>0, v_identity->>'festivalType', NULL, 'planning', jsonb_build_object('short_description',v_identity->>'shortDescription','festival_type',v_identity->>'festivalType','primary_genres',v_identity->'primaryGenres','image_url',v_identity->>'imageUrl','public_visibility',coalesce((v_identity->>'isPublic')::boolean,false),'admin_creation_key',v_key)) RETURNING * INTO v_festival;
  v_result := public.admin_create_festival_edition_with_setup(v_festival.id, p_payload || jsonb_build_object('mode','create_first_edition','existingFestivalId',v_festival.id,'idempotencyKey',v_key || ':first-edition'));
  DELETE FROM public.admin_festival_creation_requests WHERE actor_user_id=v_actor_user AND operation='admin_create_festival_edition_with_setup' AND idempotency_key=v_key || ':first-edition';
  UPDATE public.festival_editions SET edition_number=1 WHERE id=(v_result->>'edition_id')::uuid;
  v_result := v_result || jsonb_build_object('festival_id',v_festival.id,'public_route','/festivals/' || v_festival.id,'management_route','/festivals/' || v_festival.id || '/manage/editions/' || (v_result->>'edition_id'),'created',true);
  INSERT INTO public.festival_admin_audit_events(actor_profile_id, festival_id, edition_id, operation, target_type, target_id, after_snapshot, reason, idempotency_key) VALUES (v_actor, v_festival.id, (v_result->>'edition_id')::uuid, 'festival_created_with_first_edition', 'festival', v_festival.id, v_result, 'admin creation wizard', v_key);
  INSERT INTO public.admin_festival_creation_requests(actor_user_id,actor_profile_id,operation,idempotency_key,request_hash,festival_id,edition_id,result) VALUES (v_actor_user,v_actor,'admin_create_festival_with_first_edition',v_key,v_hash,v_festival.id,(v_result->>'edition_id')::uuid,v_result);
  RETURN v_result;
END $$;

GRANT EXECUTE ON FUNCTION public.admin_create_festival_with_first_edition(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_festival_edition_with_setup(uuid,jsonb) TO authenticated;
-- END DEFERRED ORIGINAL
-- BEGIN DEFERRED HARDENING
-- Forward-only hardening for Phase 1 admin festival creation.
-- This migration intentionally does not modify the previously merged
-- 20260717120000_admin_festival_creation_phase1.sql history file.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE IF EXISTS public.admin_festival_creation_requests
  ADD COLUMN IF NOT EXISTS actor_user_id uuid;

UPDATE public.admin_festival_creation_requests request
SET actor_user_id = profile.user_id
FROM public.profiles profile
WHERE request.actor_user_id IS NULL
  AND request.actor_profile_id = profile.id
  AND profile.user_id IS NOT NULL;

ALTER TABLE IF EXISTS public.admin_festival_creation_requests
  ADD COLUMN IF NOT EXISTS actor_resolution_status text NOT NULL DEFAULT 'resolved';

UPDATE public.admin_festival_creation_requests
SET actor_resolution_status = CASE WHEN actor_user_id IS NULL THEN 'historical_unresolved' ELSE 'resolved' END
WHERE actor_resolution_status IS NULL OR actor_resolution_status = 'resolved';

ALTER TABLE public.admin_festival_creation_requests
  DROP CONSTRAINT IF EXISTS admin_festival_creation_requests_actor_user_id_not_null;
ALTER TABLE public.admin_festival_creation_requests
  ADD CONSTRAINT admin_festival_creation_requests_actor_user_id_new_writes
  CHECK (actor_user_id IS NOT NULL OR actor_resolution_status = 'historical_unresolved') NOT VALID;
ALTER TABLE public.admin_festival_creation_requests
  VALIDATE CONSTRAINT admin_festival_creation_requests_actor_user_id_new_writes;

ALTER TABLE public.admin_festival_creation_requests
  DROP CONSTRAINT IF EXISTS admin_festival_creation_requests_actor_profile_id_operation_idemp_key;
ALTER TABLE public.admin_festival_creation_requests
  DROP CONSTRAINT IF EXISTS admin_festival_creation_requests_actor_user_id_operation_idempotency_key_key;
DROP INDEX IF EXISTS public.admin_festival_creation_requests_actor_profile_id_operation_idempo_key;
DROP INDEX IF EXISTS public.admin_festival_creation_requests_actor_user_operation_key;
CREATE UNIQUE INDEX IF NOT EXISTS admin_festival_creation_requests_actor_user_operation_key
  ON public.admin_festival_creation_requests(actor_user_id, operation, idempotency_key)
  WHERE actor_user_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.festival_creation_country_code(p_country text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE lower(trim(coalesce(p_country,'')))
    WHEN 'united states' THEN 'US' WHEN 'usa' THEN 'US' WHEN 'us' THEN 'US'
    WHEN 'united kingdom' THEN 'GB' WHEN 'uk' THEN 'GB' WHEN 'great britain' THEN 'GB'
    WHEN 'france' THEN 'FR' WHEN 'germany' THEN 'DE' WHEN 'spain' THEN 'ES'
    WHEN 'italy' THEN 'IT' WHEN 'netherlands' THEN 'NL' WHEN 'canada' THEN 'CA'
    WHEN 'australia' THEN 'AU' WHEN '' THEN 'ZZ'
    ELSE upper(substr(regexp_replace(trim(p_country), '[^A-Za-z]', '', 'g'), 1, 2))
  END
$$;

CREATE OR REPLACE FUNCTION public.festival_creation_currency_for_country(p_country text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE public.festival_creation_country_code(p_country)
    WHEN 'GB' THEN 'GBP'
    WHEN 'FR' THEN 'EUR' WHEN 'DE' THEN 'EUR' WHEN 'ES' THEN 'EUR' WHEN 'IT' THEN 'EUR' WHEN 'NL' THEN 'EUR'
    WHEN 'CA' THEN 'CAD' WHEN 'AU' THEN 'AUD'
    ELSE 'USD'
  END
$$;

CREATE OR REPLACE FUNCTION public.admin_festival_reference_data()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
WITH city_rows AS (
  SELECT c.id, c.name, c.country, public.festival_creation_country_code(c.country) AS country_code,
         coalesce(c.timezone,'UTC') AS timezone, public.festival_creation_currency_for_country(c.country) AS currency_code
  FROM public.cities c
), genre_rows AS (
  SELECT unnest(ARRAY['Rock','Pop','Metal','Electronic','Hip Hop','Country','Folk','Jazz','Punk','Indie','Alternative','R&B']) AS genre
  UNION SELECT DISTINCT b.genre FROM public.bands b WHERE b.genre IS NOT NULL
)
SELECT jsonb_build_object(
  'festivalTypes', jsonb_build_array('recurring','touring','one_off','community','showcase'),
  'genres', (SELECT coalesce(jsonb_agg(DISTINCT genre ORDER BY genre),'[]'::jsonb) FROM genre_rows),
  'currencies', jsonb_build_array('USD','EUR','GBP','CAD','AUD'),
  'countries', (SELECT coalesce(jsonb_agg(DISTINCT jsonb_build_object('code',country_code,'name',coalesce(country,'Unknown'))),'[]'::jsonb) FROM city_rows),
  'cities', (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'country',country_code,'countryName',country,'timezone',timezone,'currencyCode',currency_code) ORDER BY country,name),'[]'::jsonb) FROM city_rows),
  'venues', (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'cityId',city_id,'capacity',capacity) ORDER BY name),'[]'::jsonb) FROM public.venues),
  'stageTypes', jsonb_build_array('main','second','tent','club','acoustic','experimental'),
  'weatherOptions', jsonb_build_array('open_air','covered','indoor'),
  'soundOptions', jsonb_build_array('basic','standard','premium','festival_grade'),
  'lightingOptions', jsonb_build_array('basic','standard','premium','festival_grade'),
  'commercialDefaults', jsonb_build_object('currencyCode','USD','minimumTicketPriceCents',0,'maximumTicketPriceCents',10000,'defaultTicketPriceCents',2500,'fallbackCurrencyApplied',true)
)
$$;
GRANT EXECUTE ON FUNCTION public.admin_festival_reference_data() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.internal_create_festival_edition_setup(
  p_festival_id uuid, p_payload jsonb, p_actor_user_id uuid, p_actor_profile_id uuid,
  p_operation_key text, p_forced_edition_number integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_festival public.festivals%ROWTYPE; v_edition public.festival_editions%ROWTYPE; v_stage jsonb; v_stage_ids uuid[] := ARRAY[]::uuid[]; v_stage_id uuid; v_stage_number int := 0;
  v_location jsonb := coalesce(p_payload->'location','{}'::jsonb); v_edition_payload jsonb := coalesce(p_payload->'edition','{}'::jsonb); v_commercial jsonb := coalesce(p_payload->'commercial','{}'::jsonb);
  v_start timestamptz := nullif(v_edition_payload->>'startAt','')::timestamptz; v_end timestamptz := nullif(v_edition_payload->>'endAt','')::timestamptz; v_app_open timestamptz := nullif(v_edition_payload->>'applicationsOpenAt','')::timestamptz; v_app_close timestamptz := nullif(v_edition_payload->>'applicationsCloseAt','')::timestamptz; v_booking timestamptz := nullif(v_edition_payload->>'bookingDeadlineAt','')::timestamptz;
  v_city uuid := nullif(v_location->>'cityId','')::uuid; v_venue uuid := nullif(v_location->>'venueId','')::uuid; v_capacity int := coalesce((v_location->>'capacity')::int,0); v_min bigint := coalesce((v_location->>'minTicketPriceCents')::bigint,0); v_max bigint := coalesce((v_location->>'maxTicketPriceCents')::bigint,0); v_default bigint := coalesce((v_location->>'defaultTicketPriceCents')::bigint,v_min); v_number int;
BEGIN
  IF p_actor_user_id IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  SELECT * INTO v_festival FROM public.festivals WHERE id=p_festival_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'FESTIVAL_CREATE_FESTIVAL_INVALID'; END IF;
  IF p_forced_edition_number IS NULL THEN SELECT coalesce(max(edition_number),0)+1 INTO v_number FROM public.festival_editions WHERE festival_id=p_festival_id; ELSE v_number := p_forced_edition_number; END IF;
  IF v_start IS NULL OR v_end IS NULL OR v_end <= v_start OR v_start < now() OR v_app_open IS NULL OR v_app_close IS NULL OR v_app_close < v_app_open OR v_app_close >= v_start OR (v_booking IS NOT NULL AND (v_booking < v_app_close OR v_booking > v_start)) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_INVALID_DATE'; END IF;
  IF v_city IS NULL OR NOT EXISTS (SELECT 1 FROM public.cities WHERE id=v_city) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CITY_INVALID'; END IF;
  IF v_venue IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.venues WHERE id=v_venue AND city_id=v_city) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_VENUE_INVALID'; END IF;
  IF coalesce(v_edition_payload->>'timezone','') NOT IN (SELECT name FROM pg_timezone_names) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_TIMEZONE_INVALID'; END IF;
  IF coalesce(v_edition_payload->>'currencyCode','') NOT IN ('USD','EUR','GBP','CAD','AUD') THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CURRENCY_INVALID'; END IF;
  IF v_capacity <= 0 OR v_min < 0 OR v_max < v_min OR v_default < v_min OR v_default > v_max THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CAPACITY_OR_PRICE_INVALID'; END IF;
  IF v_venue IS NOT NULL AND EXISTS (SELECT 1 FROM public.venues WHERE id=v_venue AND capacity IS NOT NULL AND v_capacity > capacity) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_CAPACITY_EXCEEDED'; END IF;
  IF jsonb_array_length(coalesce(p_payload->'stages','[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_REQUIRED'; END IF;
  IF coalesce((v_commercial->>'operatingBudgetCents')::bigint,0) < 0 OR coalesce((v_commercial->>'performerBudgetCents')::bigint,0) < 0 OR coalesce((v_commercial->>'staffingBudgetCents')::bigint,0) < 0 OR coalesce((v_commercial->>'marketingBudgetCents')::bigint,0) < 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_BUDGET_INVALID'; END IF;
  INSERT INTO public.festival_editions(festival_id, edition_number, edition_year, title, description, city_id, venue_id, start_at, end_at, timezone, expected_attendance, capacity, minimum_ticket_price_cents, maximum_ticket_price_cents, currency_code, budget_cents, status, public_metadata, created_by, legacy_metadata)
  VALUES (p_festival_id, v_number, extract(year from v_start)::int, coalesce(nullif(v_edition_payload->>'title',''), v_festival.name || ' Edition ' || v_number), nullif(v_edition_payload->>'description',''), v_city, v_venue, v_start, v_end, v_edition_payload->>'timezone', coalesce((v_commercial->>'estimatedAttendance')::int, v_capacity), v_capacity, v_min, v_max, v_edition_payload->>'currencyCode', coalesce((v_commercial->>'operatingBudgetCents')::bigint,0), 'planning', jsonb_build_object('applications_open_at',v_app_open,'applications_close_at',v_app_close,'booking_deadline_at',v_booking,'site_name',v_location->>'siteName','default_ticket_price_cents',v_default,'commercial',v_commercial), p_actor_profile_id, jsonb_build_object('source','admin_creation_wizard')) RETURNING * INTO v_edition;
  INSERT INTO public.festival_edition_lifecycle_events(edition_id, from_status, to_status, actor_profile_id, reason, metadata, idempotency_key) VALUES (v_edition.id, NULL, v_edition.status, p_actor_profile_id, 'admin_edition_created', jsonb_build_object('source','admin_creation_wizard'), p_operation_key || ':lifecycle');
  FOR v_stage IN SELECT * FROM jsonb_array_elements(p_payload->'stages') LOOP
    IF nullif(trim(v_stage->>'name'),'') IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_INVALID'; END IF;
    IF EXISTS (SELECT 1 FROM public.festival_stages WHERE edition_id=v_edition.id AND lower(trim(stage_name))=lower(trim(v_stage->>'name')) AND archived_at IS NULL) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_DUPLICATE'; END IF;
    IF coalesce(v_stage->>'type','main') NOT IN ('main','second','tent','club','acoustic','experimental') THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_TYPE_INVALID'; END IF;
    IF coalesce((v_stage->>'capacity')::integer,0) <= 0 OR coalesce((v_stage->>'capacity')::integer,0) > v_capacity THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_CAPACITY_INVALID'; END IF;
    IF coalesce((v_stage->>'changeoverMinutes')::integer,30) < 5 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_STAGE_CHANGEOVER_INVALID'; END IF;
    v_stage_number := v_stage_number + 1;
    INSERT INTO public.festival_stages(festival_id, edition_id, stage_name, stage_number, capacity, stage_type, sound_capability, lighting_capability, weather_protection, default_changeover_minutes, curfew_time, public_metadata, idempotency_key)
    VALUES (p_festival_id, v_edition.id, trim(v_stage->>'name'), v_stage_number, (v_stage->>'capacity')::integer, coalesce(v_stage->>'type','main'), v_stage->>'soundCapability', v_stage->>'lightingCapability', v_stage->>'weatherProtection', coalesce((v_stage->>'changeoverMinutes')::integer,30), nullif(v_stage->>'curfew','')::time, jsonb_build_object('created_from','admin_creation_wizard'), p_operation_key || ':stage:' || v_stage_number) RETURNING id INTO v_stage_id;
    v_stage_ids := array_append(v_stage_ids, v_stage_id);
  END LOOP;
  PERFORM public.festival_audit(v_edition.id,'edition_setup_created','festival_edition',v_edition.id,'{}',to_jsonb(v_edition),'admin festival creation wizard',p_operation_key || ':audit');
  RETURN jsonb_build_object('festival_id',p_festival_id,'edition_id',v_edition.id,'stage_ids',to_jsonb(v_stage_ids),'lifecycle_status',v_edition.status,'public_route','/festivals/' || p_festival_id,'management_route','/festivals/' || p_festival_id || '/manage/editions/' || v_edition.id,'created',true);
END $$;
REVOKE ALL ON FUNCTION public.internal_create_festival_edition_setup(uuid,jsonb,uuid,uuid,text,integer) FROM PUBLIC, authenticated, anon;
GRANT EXECUTE ON FUNCTION public.internal_create_festival_edition_setup(uuid,jsonb,uuid,uuid,text,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_create_festival_edition_with_setup(p_festival_id uuid, p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_actor_user uuid := auth.uid(); v_actor uuid := public.current_profile_id_safe(); v_key text := coalesce(p_payload->>'idempotencyKey', p_payload->>'idempotency_key'); v_hash text := public.festival_creation_request_hash(p_payload); v_existing public.admin_festival_creation_requests%ROWTYPE; v_count bigint; v_mode text := coalesce(p_payload->>'mode','add_edition'); v_number int; v_result jsonb;
BEGIN
  IF v_actor_user IS NULL OR NOT coalesce(public.has_role(v_actor_user,'admin'::public.app_role), false) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  IF nullif(trim(v_key),'') IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_actor_user::text || ':admin_create_festival_edition_with_setup:' || v_key, 0));
  SELECT * INTO v_existing FROM public.admin_festival_creation_requests WHERE actor_user_id=v_actor_user AND operation='admin_create_festival_edition_with_setup' AND idempotency_key=v_key FOR UPDATE;
  IF FOUND THEN IF v_existing.request_hash <> v_hash THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_CONFLICT'; END IF; RETURN v_existing.result || jsonb_build_object('created', false); END IF;
  PERFORM 1 FROM public.festivals WHERE id=p_festival_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'FESTIVAL_CREATE_FESTIVAL_INVALID'; END IF;
  SELECT count(*), coalesce(max(edition_number),0)+1 INTO v_count, v_number FROM public.festival_editions WHERE festival_id=p_festival_id;
  IF v_mode = 'create_first_edition' THEN
    IF v_count <> 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_FIRST_EDITION_ALREADY_EXISTS'; END IF;
    v_number := 1;
  ELSIF v_mode = 'add_edition' THEN
    IF v_count = 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_ADD_EDITION_REQUIRES_EXISTING'; END IF;
  ELSE
    RAISE EXCEPTION 'FESTIVAL_CREATE_MODE_INVALID';
  END IF;
  v_result := public.internal_create_festival_edition_setup(p_festival_id,p_payload,v_actor_user,v_actor,v_key,v_number);
  INSERT INTO public.admin_festival_creation_requests(actor_user_id,actor_profile_id,operation,idempotency_key,request_hash,festival_id,edition_id,result,actor_resolution_status) VALUES (v_actor_user,v_actor,'admin_create_festival_edition_with_setup',v_key,v_hash,p_festival_id,(v_result->>'edition_id')::uuid,v_result,'resolved');
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_create_festival_with_first_edition(p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_actor_user uuid := auth.uid(); v_actor uuid := public.current_profile_id_safe(); v_key text := coalesce(p_payload->>'idempotencyKey', p_payload->>'idempotency_key'); v_hash text := public.festival_creation_request_hash(p_payload); v_existing public.admin_festival_creation_requests%ROWTYPE; v_identity jsonb := coalesce(p_payload->'identity','{}'::jsonb); v_location jsonb := coalesce(p_payload->'location','{}'::jsonb); v_festival public.festivals%ROWTYPE; v_result jsonb; v_name text := trim(coalesce(v_identity->>'name',''));
BEGIN
  IF v_actor_user IS NULL OR NOT coalesce(public.has_role(v_actor_user,'admin'::public.app_role), false) THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  IF nullif(trim(v_key),'') IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_actor_user::text || ':admin_create_festival_with_first_edition:' || v_key, 0));
  SELECT * INTO v_existing FROM public.admin_festival_creation_requests WHERE actor_user_id=v_actor_user AND operation='admin_create_festival_with_first_edition' AND idempotency_key=v_key FOR UPDATE;
  IF FOUND THEN IF v_existing.request_hash <> v_hash THEN RAISE EXCEPTION 'FESTIVAL_CREATE_IDEMPOTENCY_CONFLICT'; END IF; RETURN v_existing.result || jsonb_build_object('created', false); END IF;
  IF length(v_name) < 3 OR length(v_name) > 120 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_NAME_INVALID'; END IF;
  IF length(coalesce(v_identity->>'shortDescription','')) > 240 OR length(coalesce(v_identity->>'fullDescription','')) > 5000 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_DESCRIPTION_INVALID'; END IF;
  IF coalesce(v_identity->>'festivalType','') NOT IN ('recurring','touring','one_off','community','showcase') THEN RAISE EXCEPTION 'FESTIVAL_CREATE_TYPE_INVALID'; END IF;
  IF jsonb_array_length(coalesce(v_identity->'primaryGenres','[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'FESTIVAL_CREATE_GENRE_INVALID'; END IF;
  INSERT INTO public.festivals(name, description, city_id, genre, scale, owner_profile_id, status, public_metadata)
  VALUES (v_name, coalesce(nullif(v_identity->>'fullDescription',''), v_identity->>'shortDescription'), nullif(v_location->>'cityId','')::uuid, (v_identity->'primaryGenres')->>0, v_identity->>'festivalType', NULL, 'planning', jsonb_build_object('short_description',v_identity->>'shortDescription','festival_type',v_identity->>'festivalType','primary_genres',v_identity->'primaryGenres','image_url',v_identity->>'imageUrl','public_visibility',coalesce((v_identity->>'isPublic')::boolean,false),'admin_creation_key',v_key)) RETURNING * INTO v_festival;
  v_result := public.internal_create_festival_edition_setup(v_festival.id, p_payload || jsonb_build_object('mode','create_first_edition','existingFestivalId',v_festival.id), v_actor_user, v_actor, v_key, 1);
  v_result := v_result || jsonb_build_object('festival_id',v_festival.id,'public_route','/festivals/' || v_festival.id,'management_route','/festivals/' || v_festival.id || '/manage/editions/' || (v_result->>'edition_id'),'created',true);
  INSERT INTO public.festival_admin_audit_events(actor_profile_id, festival_id, edition_id, operation, target_type, target_id, after_snapshot, reason, idempotency_key) VALUES (v_actor, v_festival.id, (v_result->>'edition_id')::uuid, 'festival_created_with_first_edition', 'festival', v_festival.id, v_result, 'admin creation wizard', v_key);
  INSERT INTO public.admin_festival_creation_requests(actor_user_id,actor_profile_id,operation,idempotency_key,request_hash,festival_id,edition_id,result,actor_resolution_status) VALUES (v_actor_user,v_actor,'admin_create_festival_with_first_edition',v_key,v_hash,v_festival.id,(v_result->>'edition_id')::uuid,v_result,'resolved');
  RETURN v_result;
END $$;
GRANT EXECUTE ON FUNCTION public.admin_create_festival_with_first_edition(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_festival_edition_with_setup(uuid,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_festival_edition_lifecycle_options(p_edition_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE v_status public.festival_edition_status; v_targets public.festival_edition_status[] := ARRAY['concept','planning','applications_open','booking','announced','on_sale','setup','live','settling','completed','postponed','cancelled','abandoned']::public.festival_edition_status[]; v_is_admin boolean := coalesce(public.has_role(auth.uid(),'admin'::public.app_role), false);
BEGIN
  IF auth.uid() IS NULL OR NOT v_is_admin THEN RAISE EXCEPTION 'FESTIVAL_CREATE_PERMISSION_DENIED'; END IF;
  SELECT status INTO v_status FROM public.festival_editions WHERE id=p_edition_id;
  IF v_status IS NULL THEN RAISE EXCEPTION 'FESTIVAL_CREATE_EDITION_INVALID'; END IF;
  RETURN jsonb_build_object('editionId',p_edition_id,'currentState',v_status,'transitions',(SELECT jsonb_agg(jsonb_build_object('targetState',t,'available',public.validate_festival_edition_transition(v_status,t) AND t<>v_status,'blockers',CASE WHEN public.validate_festival_edition_transition(v_status,t) AND t<>v_status THEN '[]'::jsonb ELSE jsonb_build_array('Transition is not valid from current state') END,'warnings',CASE WHEN t IN ('live','postponed','cancelled','abandoned') THEN jsonb_build_array('This transition changes public operations and may notify players.') ELSE '[]'::jsonb END,'adminOverrideAllowed',t IN ('postponed','cancelled','abandoned'),'reasonRequired',t IN ('postponed','cancelled','abandoned'),'confirmationRequired',t IN ('live','postponed','cancelled','abandoned'),'severity',CASE WHEN t IN ('cancelled','abandoned') THEN 'destructive' WHEN t IN ('live','postponed') THEN 'warning' ELSE 'standard' END,'explanation',CASE WHEN t='applications_open' THEN 'Open band applications for this edition.' WHEN t='booking' THEN 'Close applications and begin booking decisions.' WHEN t='announced' THEN 'Publish confirmed festival details.' WHEN t='on_sale' THEN 'Open ticket sales for the announced edition.' WHEN t='setup' THEN 'Move operations into final event setup.' WHEN t='live' THEN 'Start live operation for the festival edition.' WHEN t='settling' THEN 'Close live operation and prepare settlement.' WHEN t='completed' THEN 'Mark settlement and outcomes complete.' WHEN t='postponed' THEN 'Postpone this edition and preserve its data.' WHEN t='cancelled' THEN 'Cancel this edition.' WHEN t='abandoned' THEN 'Abandon an unrecoverable edition.' ELSE 'Move the edition to ' || replace(t::text,'_',' ') || '.' END)) FROM unnest(v_targets) t));
END $$;
GRANT EXECUTE ON FUNCTION public.admin_festival_edition_lifecycle_options(uuid) TO authenticated, service_role;
-- END DEFERRED HARDENING
END;
$phase1_deferred_replay$;
