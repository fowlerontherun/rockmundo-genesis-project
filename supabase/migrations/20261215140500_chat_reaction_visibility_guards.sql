-- Parent message RLS continues to govern room visibility.
drop policy if exists "chat_reactions_read" on public.global_chat_reactions;
create policy "chat_reactions_read" on public.global_chat_reactions for select to authenticated using (
 (select public.current_profile_id()) is not null
 and exists(select 1 from public.global_chat m where m.id=global_chat_reactions.message_id)
 and (profile_id=(select public.current_profile_id()) or (
 not public.are_profiles_blocked((select public.current_profile_id()),profile_id)
 and not public.is_profile_muted((select public.current_profile_id()),profile_id)
 )));
drop policy if exists "chat_reactions_insert" on public.global_chat_reactions;
create policy "chat_reactions_insert" on public.global_chat_reactions for insert to authenticated with check (
 profile_id=(select public.current_profile_id())
 and exists(select 1 from public.global_chat m where m.id=global_chat_reactions.message_id));
drop policy if exists "chat_reactions_delete" on public.global_chat_reactions;
create policy "chat_reactions_delete" on public.global_chat_reactions for delete to authenticated using (
 profile_id=(select public.current_profile_id())
 and exists(select 1 from public.global_chat m where m.id=global_chat_reactions.message_id));
-- Group reactions must be removed through the membership-validating RPC.
drop policy if exists "dm_reactions_remove" on public.direct_message_reactions;
create policy "dm_reactions_remove" on public.direct_message_reactions for delete to authenticated using (
 profile_id=(select public.current_profile_id())
 and exists(select 1 from public.direct_messages m where m.id=direct_message_reactions.message_id
 and m.recipient_profile_id is not null
 and ((select public.current_profile_id())=m.sender_profile_id or (select public.current_profile_id())=m.recipient_profile_id)
 and not public.are_profiles_blocked(m.sender_profile_id,m.recipient_profile_id)));
revoke all on public.global_chat_reactions,public.direct_message_reactions from public,anon;
revoke update,truncate,references,trigger on public.global_chat_reactions,public.direct_message_reactions from authenticated;
