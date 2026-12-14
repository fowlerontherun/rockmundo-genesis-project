-- Group history is served by the membership-synchronising RPC, not raw message rows.
-- Realtime consumers retain their existing polling fallback.
alter table public.direct_messages enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.conversations enable row level security;
drop policy if exists "Group messages read by conversation members" on public.direct_messages;
drop policy if exists "DM read by participants" on public.direct_messages;
create policy "Active character reads direct messages" on public.direct_messages for select to authenticated
using (recipient_profile_id is not null and public.current_profile_id() in (sender_profile_id,recipient_profile_id));
create policy "No raw group history" on public.direct_messages as restrictive for select to authenticated
using (recipient_profile_id is not null);
drop policy if exists "Participants read their memberships" on public.conversation_participants;
create policy "Active character reads own membership" on public.conversation_participants for select to authenticated
using (profile_id=public.current_profile_id() and left_at is null);
drop policy if exists "Participants update their own membership" on public.conversation_participants;
drop policy if exists "Participants read their conversations" on public.conversations;
create policy "Active character reads direct conversation metadata" on public.conversations for select to authenticated
using (type='direct' and exists(select 1 from public.conversation_participants cp where cp.conversation_id=conversations.id and cp.profile_id=public.current_profile_id() and cp.left_at is null));
revoke all on public.conversation_participants,public.conversations from public,anon,authenticated;
grant select on public.conversation_participants,public.conversations to authenticated;
revoke all on public.direct_messages from public,anon;
revoke update,truncate,trigger,references on public.direct_messages from authenticated;
grant update(read_at) on public.direct_messages to authenticated;
