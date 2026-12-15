-- Preserve account-wide non-chat alerts; scope chat alerts to the active character.
create or replace function public.can_read_chat_notification(p_notification uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from public.notifications n
 where n.id=p_notification and n.user_id=auth.uid() and n.profile_id=public.current_profile_id()
 and case
 when n.type='direct_message' then exists(
   select 1 from public.direct_messages dm
   join public.conversation_participants cp on cp.conversation_id=dm.conversation_id and cp.profile_id=n.profile_id and cp.left_at is null
   where dm.id::text=n.metadata->>'message_id' and dm.conversation_id::text=n.metadata->>'conversation_id'
   and (dm.recipient_profile_id=n.profile_id or dm.recipient_profile_id is null)
   and not public.are_profiles_blocked(n.profile_id,dm.sender_profile_id)
   and not public.is_profile_muted(n.profile_id,dm.sender_profile_id)
 )
 when n.metadata ? 'chat_message_id' then exists(
   select 1 from public.global_chat g where g.id::text=n.metadata->>'chat_message_id'
   and g.channel in ('world','help','recruit') and g.profile_id is not null
   and not public.are_profiles_blocked(n.profile_id,g.profile_id)
   and not public.is_profile_muted(n.profile_id,g.profile_id)
 )
 else false end
 );
$$;
revoke execute on function public.can_read_chat_notification(uuid) from public,anon;
grant execute on function public.can_read_chat_notification(uuid) to authenticated;
drop policy if exists "Chat alerts active character visibility" on public.notifications;
create policy "Chat alerts active character visibility" on public.notifications as restrictive for select to authenticated
using (case when type='direct_message' or metadata ? 'chat_message_id' then public.can_read_chat_notification(id) else true end);
-- Existing ownership policy still applies to all rows.
drop policy if exists "Chat alerts active character update" on public.notifications;
create policy "Chat alerts active character update" on public.notifications as restrictive for update to authenticated
using (case when type='direct_message' or metadata ? 'chat_message_id' then public.can_read_chat_notification(id) else true end)
with check (case when type='direct_message' or metadata ? 'chat_message_id' then profile_id=(select public.current_profile_id()) else true end);
drop policy if exists "Chat alerts active character delete" on public.notifications;
create policy "Chat alerts active character delete" on public.notifications as restrictive for delete to authenticated
using (case when type='direct_message' or metadata ? 'chat_message_id' then public.can_read_chat_notification(id) else true end);
