-- Add targeted indexes for the current chat query paths; retain existing indexes.
set local lock_timeout = '3s';
create index if not exists global_chat_channel_history_idx on public.global_chat(channel,created_at desc,id desc);
create index if not exists global_chat_sender_channel_recent_idx on public.global_chat(user_id,channel,created_at desc);
create index if not exists direct_messages_conversation_history_idx on public.direct_messages(conversation_id,created_at desc,id desc);
create index if not exists direct_messages_channel_history_idx on public.direct_messages(channel_id,created_at desc,id desc);
create index if not exists conversation_participants_active_profile_idx on public.conversation_participants(profile_id,conversation_id) where left_at is null;
create index if not exists notifications_chat_conversation_recent_idx on public.notifications(profile_id,(metadata->>'conversation_id'),created_at desc) where type='direct_message';
