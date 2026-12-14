-- All supported private message send functions are SECURITY DEFINER and validate the caller.
-- Remove direct client inserts so conversation and reply checks cannot be bypassed.
revoke insert on public.direct_messages from public,anon,authenticated;
drop policy if exists "DM insert by sender" on public.direct_messages;
