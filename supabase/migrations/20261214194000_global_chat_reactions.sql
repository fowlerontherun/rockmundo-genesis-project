create table if not exists public.global_chat_reactions (
 message_id uuid not null references public.global_chat(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 emoji text not null check (emoji in ('🔥','🤘','👏','❤️','🎸','😂')),
 created_at timestamptz not null default now(),
 primary key (message_id, profile_id, emoji)
);
alter table public.global_chat_reactions enable row level security;
revoke all on public.global_chat_reactions from public, anon, authenticated;
grant select, insert, delete on public.global_chat_reactions to authenticated;
drop policy if exists chat_reactions_read on public.global_chat_reactions;
create policy chat_reactions_read on public.global_chat_reactions for select to authenticated using (exists (select 1 from public.global_chat m where m.id = global_chat_reactions.message_id));
drop policy if exists chat_reactions_insert on public.global_chat_reactions;
create policy chat_reactions_insert on public.global_chat_reactions for insert to authenticated with check (exists (select 1 from public.global_chat m where m.id = global_chat_reactions.message_id) and exists (select 1 from public.profiles p where p.id = global_chat_reactions.profile_id and p.user_id = (select auth.uid())));
drop policy if exists chat_reactions_delete on public.global_chat_reactions;
create policy chat_reactions_delete on public.global_chat_reactions for delete to authenticated using (exists (select 1 from public.global_chat m where m.id = global_chat_reactions.message_id) and exists (select 1 from public.profiles p where p.id = global_chat_reactions.profile_id and p.user_id = (select auth.uid())));
create index if not exists global_chat_reactions_profile_idx on public.global_chat_reactions(profile_id);
