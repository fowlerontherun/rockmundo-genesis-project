-- Keep existing character and target limits; add account-wide ceilings for chat only.
create or replace function chat_internal.guard_account_chat_rate() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_actor uuid:=public.current_profile_id(); v_surface text; v_limit integer;
begin
 if v_user is null then return new; end if;
 if tg_table_name='global_chat' then v_surface:='chat_message'; v_limit:=30;
 elsif tg_table_name='direct_messages' then v_surface:='direct_message'; v_limit:=30;
 else v_surface:='chat_reaction'; v_limit:=60; end if;
 if v_actor is null then raise exception 'Active profile is required'; end if;
 if tg_table_name='global_chat' then
  if new.user_id is distinct from v_user or (new.profile_id is not null and new.profile_id is distinct from v_actor) then raise exception 'Invalid chat character'; end if;
 elsif tg_table_name='direct_messages' then
  if new.sender_profile_id is distinct from v_actor then raise exception 'Invalid chat character'; end if;
 else
  if new.profile_id is distinct from v_actor then raise exception 'Invalid reaction character'; end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chat-account:'||v_user::text||':'||v_surface,0));
 if (select count(*) from public.social_rate_limit_events e join public.profiles p on p.id=e.actor_profile_id
 where p.user_id=v_user and e.surface=v_surface and e.scope='global' and e.created_at>=now()-interval '60 seconds')>=v_limit then
 raise exception 'Too many social actions. Please wait before trying again.' using errcode='P0001';
 end if;
 return new;
end $$;
revoke all on function chat_internal.guard_account_chat_rate() from public,anon,authenticated;
-- Trigger names sort before the existing per-character counters; the account lock
-- remains held until commit, including during duplicate-message checks.
do $$declare t text; begin
 foreach t in array array['global_chat','direct_messages','global_chat_reactions','direct_message_reactions'] loop
 execute format('drop trigger if exists aa_chat_account_rate on public.%I',t);
 execute format('create trigger aa_chat_account_rate before insert on public.%I for each row execute function chat_internal.guard_account_chat_rate()',t);
 end loop;
end$$;
