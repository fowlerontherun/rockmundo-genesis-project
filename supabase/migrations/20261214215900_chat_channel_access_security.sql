-- Roleplay club/city/scene chat uses social_room_messages, not global_chat.
create or replace function public.caller_can_use_chat_channel(p_channel text)
returns boolean language sql stable security definer set search_path='' as $$
 select case
 when auth.uid() is null or public.current_profile_id() is null then false
 when p_channel in ('world','help','recruit') then true
 when public.chat_channel_band_id(p_channel) is not null then
 exists(select 1 from public.band_members bm where bm.band_id=public.chat_channel_band_id(p_channel) and bm.profile_id=public.current_profile_id() and bm.member_status='active')
 or exists(select 1 from public.bands b where b.id=public.chat_channel_band_id(p_channel) and b.leader_id=public.current_profile_id())
 else false end
$$;
revoke execute on function public.caller_can_use_chat_channel(text) from public,anon;
grant execute on function public.caller_can_use_chat_channel(text) to authenticated,service_role;
