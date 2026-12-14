create table if not exists public.direct_message_reactions (
 message_id uuid not null references public.direct_messages(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 emoji text not null check (emoji in ('🔥','🤘','👏','❤️','🎸','😂')),
 primary key(message_id,profile_id,emoji)
);
alter table public.direct_message_reactions enable row level security;
revoke all on public.direct_message_reactions from public,anon,authenticated;
grant select,insert,delete on public.direct_message_reactions to authenticated;
create policy dm_reactions_read on public.direct_message_reactions for select to authenticated using (
 exists (select 1 from public.direct_messages m where m.id=message_id and m.recipient_profile_id is not null
 and public.current_profile_id() in (m.sender_profile_id,m.recipient_profile_id)
 and profile_id in (m.sender_profile_id,m.recipient_profile_id)
 and not public.are_profiles_blocked(m.sender_profile_id,m.recipient_profile_id)
 and not public.is_profile_muted(public.current_profile_id(),profile_id))
);
create policy dm_reactions_add on public.direct_message_reactions for insert to authenticated with check (
 profile_id=public.current_profile_id() and exists (select 1 from public.direct_messages m where m.id=message_id and m.recipient_profile_id is not null
 and public.current_profile_id() in (m.sender_profile_id,m.recipient_profile_id)
 and not public.are_profiles_blocked(m.sender_profile_id,m.recipient_profile_id))
);
create policy dm_reactions_remove on public.direct_message_reactions for delete to authenticated using (profile_id=public.current_profile_id());
