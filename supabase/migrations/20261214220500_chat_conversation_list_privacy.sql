CREATE OR REPLACE FUNCTION public.list_social_conversations_v2(p_include_archived boolean DEFAULT false, p_search_query text DEFAULT NULL::text, p_page_limit integer DEFAULT 30, p_before_activity_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_me uuid:=public.current_profile_id();
  v_items jsonb;
  v_group uuid;
BEGIN
  IF auth.uid() IS NULL OR v_me IS NULL THEN RETURN '[]'::jsonb; END IF;
  -- Synchronize only groups in which the caller has a current cached membership.
  FOR v_group IN SELECT c.id FROM public.conversations c JOIN public.conversation_participants cp ON cp.conversation_id=c.id WHERE cp.profile_id=v_me AND cp.left_at IS NULL AND c.type='group' AND c.membership_source='authoritative' ORDER BY c.id LOOP
    PERFORM public._sync_authoritative_conversation_members(v_group);
  END LOOP;

  SELECT coalesce(jsonb_agg(item ORDER BY sort_at DESC),'[]'::jsonb) INTO v_items
  FROM (
    SELECT jsonb_build_object(
      'conversationId',c.id,
      'type',c.type,
      'title',CASE WHEN c.type='group' THEN c.title ELSE coalesce(other.display_name,other.username,'Player') END,
      'contextType',c.context_type,
      'contextId',c.context_id,
      'otherProfileId',CASE WHEN c.type='direct' THEN other.id ELSE NULL END,
      'otherDisplayName',CASE WHEN c.type='direct' THEN other.display_name ELSE NULL END,
      'otherUsername',CASE WHEN c.type='direct' THEN other.username ELSE NULL END,
      'otherAvatarUrl',CASE WHEN c.type='direct' THEN other.avatar_url ELSE NULL END,
      'participantCount',(SELECT count(*) FROM public.conversation_participants p2 WHERE p2.conversation_id=c.id AND p2.left_at IS NULL),
      'myRole',mine.role,
      'lastMessageId',visible.id,
      'lastMessageAt',visible.created_at,
      'lastMessagePreview',left(visible.body,160),
      'unreadCount',(
        SELECT count(*) FROM public.direct_messages dm
        WHERE dm.conversation_id=c.id
          AND dm.sender_profile_id<>v_me
          AND (mine.last_read_at IS NULL OR dm.created_at>mine.last_read_at)
          AND NOT public.are_profiles_blocked(v_me,dm.sender_profile_id)
          AND NOT public.is_profile_muted(v_me,dm.sender_profile_id)
      ),
      'archivedAt',mine.archived_at,
      'mutedUntil',mine.muted_until,
      'isClosed',c.is_closed
    ) AS item,
    coalesce(visible.created_at,c.created_at) AS sort_at
    FROM public.conversations c
    JOIN public.conversation_participants mine ON mine.conversation_id=c.id AND mine.profile_id=v_me AND mine.left_at IS NULL
    LEFT JOIN LATERAL (
      SELECT p.* FROM public.conversation_participants op JOIN public.profiles p ON p.id=op.profile_id
      WHERE op.conversation_id=c.id AND op.profile_id<>v_me AND op.left_at IS NULL AND c.type='direct' LIMIT 1
    ) other ON true
    LEFT JOIN LATERAL (
      SELECT dm.id,dm.created_at,dm.body FROM public.direct_messages dm
      WHERE dm.conversation_id=c.id AND (dm.sender_profile_id=v_me OR (NOT public.are_profiles_blocked(v_me,dm.sender_profile_id) AND NOT public.is_profile_muted(v_me,dm.sender_profile_id)))
      ORDER BY dm.created_at DESC,dm.id DESC LIMIT 1
    ) visible ON true
    WHERE (p_include_archived OR mine.archived_at IS NULL)
      AND (p_before_activity_at IS NULL OR coalesce(visible.created_at,c.created_at)<p_before_activity_at)
      AND (
        p_search_query IS NULL OR btrim(p_search_query)='' OR
        coalesce(c.title,'') ILIKE '%'||btrim(p_search_query)||'%' OR
        coalesce(other.display_name,'') ILIKE '%'||btrim(p_search_query)||'%' OR
        coalesce(other.username,'') ILIKE '%'||btrim(p_search_query)||'%'
      )
      AND (c.type<>'direct' OR (other.id IS NOT NULL AND NOT public.are_profiles_blocked(v_me,other.id)))
    ORDER BY coalesce(visible.created_at,c.created_at) DESC
    LIMIT greatest(1,least(coalesce(p_page_limit,30),100))
  ) rows;

  RETURN v_items;
END;
$function$

revoke execute on function public.list_social_conversations_v2(boolean,text,integer,timestamptz) from public,anon;
grant execute on function public.list_social_conversations_v2(boolean,text,integer,timestamptz) to authenticated,service_role;
