-- REVIEW CANDIDATE ONLY. Not an automatically applied migration.
-- Compare the installed functions, constraints and policies with this
-- candidate and exercise authenticated fixtures on staging before applying.
BEGIN;

CREATE OR REPLACE FUNCTION private.can_access_festival_chat(p_edition uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
   SELECT 1
   FROM public.festival_player_attendance a
   JOIN public.profiles p ON p.id=a.profile_id
   JOIN public.festival_editions_v2 e ON e.id=a.festival_edition_id
   JOIN public.cities c ON c.id=e.city_id
   JOIN public.festival_issued_tickets t ON t.id=a.admission_ticket_id
   JOIN public.festival_ticket_products product ON product.id=t.festival_ticket_product_id
   JOIN public.festival_ticket_plans plan ON plan.id=product.festival_ticket_plan_id
   WHERE auth.uid() IS NOT NULL
     AND p.id=public.current_profile_id() AND p.user_id=auth.uid()
     AND p.died_at IS NULL AND p.deleted_at IS NULL
     AND a.festival_edition_id=p_edition AND a.status='attending'
     AND a.checked_in_at IS NOT NULL AND a.left_at IS NULL AND a.completed_at IS NULL
     AND t.status='used' AND t.holder_profile_id=p.id
     AND t.festival_launch_id=a.festival_launch_id
     AND product.product_class='admission' AND plan.festival_edition_id=e.id
     AND e.status NOT IN ('cancelled','completed')
     AND p.current_city_id=e.city_id
     AND (now() AT TIME ZONE coalesce(nullif(c.timezone,''),'UTC'))::date
       BETWEEN e.starts_on AND e.ends_on
 );
$$;
REVOKE ALL ON FUNCTION private.can_access_festival_chat(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.can_access_festival_chat(uuid) TO authenticated,service_role;

-- Keep the existing active-character room rules and add an edition-only branch.
-- Verify against pg_get_functiondef on the target before installing.
CREATE OR REPLACE FUNCTION private.social_active_room_access(p_room text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_profile uuid := public.current_profile_id(); v_kind text; v_id uuid;
BEGIN
 IF auth.uid() IS NULL OR v_profile IS NULL OR NOT EXISTS (
   SELECT 1 FROM public.profiles WHERE id=v_profile AND user_id=auth.uid() AND died_at IS NULL
 ) THEN RETURN false; END IF;
 IF p_room IS NULL OR p_room !~ '^(city|club|scene|festival):[0-9a-f-]{36}$' THEN RETURN false; END IF;
 v_kind:=split_part(p_room,':',1);
 BEGIN v_id:=split_part(p_room,':',2)::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END;
 IF v_kind='city' THEN RETURN EXISTS (SELECT 1 FROM public.profiles WHERE id=v_profile AND current_city_id=v_id);
 ELSIF v_kind='club' THEN RETURN EXISTS (SELECT 1 FROM public.club_presence WHERE profile_id=v_profile AND club_id=v_id AND (expires_at IS NULL OR expires_at>now()));
 ELSIF v_kind='festival' THEN RETURN private.can_access_festival_chat(v_id);
 ELSE RETURN EXISTS (SELECT 1 FROM public.roleplay_scene_members WHERE profile_id=v_profile AND scene_id=v_id); END IF;
END $$;

-- Legacy posting/reporting RPCs call this second helper. Preserve its existing
-- city/club/scene behavior; only the new festival branch uses the strict helper.
CREATE OR REPLACE FUNCTION private.can_access_social_room(p_room text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_kind text := split_part(p_room,':',1); v_id uuid;
BEGIN
 BEGIN v_id:=split_part(p_room,':',2)::uuid; EXCEPTION WHEN others THEN RETURN false; END;
 IF v_kind='city' THEN
  RETURN EXISTS (SELECT 1 FROM public.profiles WHERE user_id=auth.uid() AND current_city_id=v_id AND died_at IS NULL);
 ELSIF v_kind='club' THEN
  RETURN EXISTS (SELECT 1 FROM public.club_presence c JOIN public.profiles p ON p.id=c.profile_id
   WHERE c.club_id=v_id AND p.user_id=auth.uid() AND (c.expires_at IS NULL OR c.expires_at>now()));
 ELSIF v_kind='scene' THEN
  RETURN private._is_scene_member(v_id);
 ELSIF v_kind='festival' THEN
  RETURN private.social_active_room_access(p_room);
 END IF;
 RETURN false;
END $$;

REVOKE ALL ON FUNCTION private.social_active_room_access(text),private.can_access_social_room(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.social_active_room_access(text),private.can_access_social_room(text) TO authenticated,service_role;

ALTER TABLE public.social_room_messages DROP CONSTRAINT social_room_messages_room_key_check;
ALTER TABLE public.social_room_messages ADD CONSTRAINT social_room_messages_room_key_check
 CHECK (room_key ~ '^(city|club|scene|festival):[0-9a-f-]{36}$');

-- Festival text rooms must not silently enable XP-generating roleplay actions.
CREATE OR REPLACE FUNCTION private.reject_festival_room_interaction()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.room_key LIKE 'festival:%' THEN RAISE EXCEPTION 'festival_room_text_only'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.reject_festival_room_interaction() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS reject_festival_room_interaction ON public.social_interactions;
CREATE TRIGGER reject_festival_room_interaction BEFORE INSERT OR UPDATE ON public.social_interactions
 FOR EACH ROW EXECUTE FUNCTION private.reject_festival_room_interaction();

-- This candidate deliberately does not enable any public broadcast topics,
-- widen direct table write grants, or modify the existing room RLS.
-- Staging must verify actual room_messages_read and write trigger definitions.
COMMIT;
