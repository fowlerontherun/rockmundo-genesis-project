-- Preserve channel permissions while applying the active character's safety preferences.
alter table public.global_chat enable row level security;
drop policy if exists "Chat safety visibility" on public.global_chat;
create policy "Chat safety visibility" on public.global_chat as restrictive for select to authenticated
using (profile_id is null or profile_id=(select public.current_profile_id()) or
 (not public.are_profiles_blocked((select public.current_profile_id()),profile_id)
 and not public.is_profile_muted((select public.current_profile_id()),profile_id)));
drop policy if exists "Blocked direct senders hidden" on public.direct_messages;
create policy "Blocked direct senders hidden" on public.direct_messages as restrictive for select to authenticated
using (sender_profile_id=(select public.current_profile_id()) or not public.are_profiles_blocked((select public.current_profile_id()),sender_profile_id));
create or replace function public.get_conversation_messages_v2(p_conversation_id uuid,p_page_limit integer default 100,p_before_created_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_me uuid:=public.current_profile_id(); v_items jsonb; v_group boolean;
begin
 if auth.uid() is null or v_me is null then raise exception 'active_profile_required'; end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=p_conversation_id and cp.profile_id=v_me and cp.left_at is null) then raise exception 'conversation_not_found'; end if;
 select (c.type='group' and c.membership_source='authoritative') into v_group from public.conversations c where c.id=p_conversation_id;
 if v_group then perform public._sync_authoritative_conversation_members(p_conversation_id); end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=p_conversation_id and cp.profile_id=v_me and cp.left_at is null) then return '[]'::jsonb; end if;
 select coalesce(jsonb_agg(item order by created_at asc,id asc),'[]'::jsonb) into v_items from (
 select jsonb_build_object('id',dm.id,'conversationId',dm.conversation_id,'senderProfileId',dm.sender_profile_id,'senderDisplayName',coalesce(p.display_name,p.username,'Player'),'senderAvatarUrl',p.avatar_url,'body',dm.body,'replyToMessageId',dm.reply_to_message_id,'createdAt',dm.created_at,'readAt',case when dm.recipient_profile_id=v_me then dm.read_at else null end) item,dm.created_at,dm.id
 from public.direct_messages dm join public.profiles p on p.id=dm.sender_profile_id
 where dm.conversation_id=p_conversation_id and (p_before_created_at is null or dm.created_at<p_before_created_at)
 and (dm.sender_profile_id=v_me or (not public.are_profiles_blocked(v_me,dm.sender_profile_id) and not public.is_profile_muted(v_me,dm.sender_profile_id)))
 order by dm.created_at desc,dm.id desc limit greatest(1,least(coalesce(p_page_limit,100),200))
 ) rows;
 return v_items;
end $$;
revoke all on function public.get_conversation_messages_v2(uuid,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.get_conversation_messages_v2(uuid,integer,timestamptz) to authenticated;
