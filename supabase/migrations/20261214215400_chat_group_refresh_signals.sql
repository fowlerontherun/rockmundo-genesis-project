-- One replaceable signal per recipient and group; no message body or sender identity.
create table if not exists public.chat_group_refresh_signals (
 profile_id uuid not null references public.profiles(id) on delete cascade,
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 version uuid not null default gen_random_uuid(),
 primary key(profile_id,conversation_id)
);
alter table public.chat_group_refresh_signals enable row level security;
revoke all on public.chat_group_refresh_signals from public,anon,authenticated;
grant select on public.chat_group_refresh_signals to authenticated;
drop policy if exists "Own active group signals" on public.chat_group_refresh_signals;
create policy "Own active group signals" on public.chat_group_refresh_signals for select to authenticated using (
 profile_id=(select public.current_profile_id()) and exists (
 select 1 from public.conversation_participants cp where cp.profile_id=chat_group_refresh_signals.profile_id and cp.conversation_id=chat_group_refresh_signals.conversation_id and cp.left_at is null
 ));
create or replace function chat_internal.signal_group_message() returns trigger language plpgsql security definer set search_path='' as $$
declare v_me uuid:=public.current_profile_id(); v_authoritative boolean;
begin
 if auth.uid() is null or new.conversation_id is null or new.recipient_profile_id is not null or v_me is distinct from new.sender_profile_id then return new; end if;
 select c.membership_source='authoritative' into v_authoritative from public.conversations c where c.id=new.conversation_id and c.type='group' and not c.is_closed;
 if not found then return new; end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=new.conversation_id and cp.profile_id=v_me and cp.left_at is null) then return new; end if;
 if v_authoritative then perform public._sync_authoritative_conversation_members(new.conversation_id); end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=new.conversation_id and cp.profile_id=v_me and cp.left_at is null) then return new; end if;
 insert into public.chat_group_refresh_signals(profile_id,conversation_id,version)
 select cp.profile_id,new.conversation_id,gen_random_uuid()
 from public.conversation_participants cp join public.profiles p on p.id=cp.profile_id
 where cp.conversation_id=new.conversation_id and cp.left_at is null and cp.profile_id<>v_me and p.died_at is null
 and not public.are_profiles_blocked(v_me,cp.profile_id) and not public.is_profile_muted(cp.profile_id,v_me)
 order by cp.profile_id limit 100
 on conflict(profile_id,conversation_id) do update set version=excluded.version;
 return new;
exception when others then raise warning 'Group refresh signal failed: %',sqlstate; return new;
end $$;
revoke all on function chat_internal.signal_group_message() from public,anon,authenticated;
drop trigger if exists trg_chat_group_refresh_signal on public.direct_messages;
create trigger trg_chat_group_refresh_signal after insert on public.direct_messages for each row execute function chat_internal.signal_group_message();
do $$begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_group_refresh_signals') then
 alter publication supabase_realtime add table public.chat_group_refresh_signals;
 end if;
end$$;
