create or replace function public.set_my_chat_conversation_preferences(p_conversation_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_me uuid:=public.current_profile_id();
begin
 if auth.uid() is null or v_me is null then raise exception 'active_profile_required'; end if;
 if p_action not in ('archive','restore','mute_1h','mute_24h','unmute') or p_action is null then raise exception 'invalid_action'; end if;
 update public.conversation_participants cp set
 archived_at=case when p_action='archive' then now() when p_action='restore' then null else cp.archived_at end,
 muted_until=case when p_action='mute_1h' then now()+interval '1 hour' when p_action='mute_24h' then now()+interval '24 hours' when p_action='unmute' then null else cp.muted_until end,
 updated_at=now()
 where cp.conversation_id=p_conversation_id and cp.profile_id=v_me and cp.left_at is null;
 return found;
end $$;
revoke all on function public.set_my_chat_conversation_preferences(uuid,text) from public,anon,authenticated;
grant execute on function public.set_my_chat_conversation_preferences(uuid,text) to authenticated;
