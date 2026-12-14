create or replace function chat_internal.guard_reaction_insert() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null then
  if new.profile_id is distinct from public.current_profile_id() then raise exception 'Invalid reaction character'; end if;
  perform public._enforce_social_rate_limit('chat_reaction','global',new.profile_id,null,60,60,'{}'::jsonb);
 end if;
 return new;
end $$;
revoke all on function chat_internal.guard_reaction_insert() from public,anon,authenticated;
drop trigger if exists trg_chat_reaction_limit on public.global_chat_reactions;
create trigger trg_chat_reaction_limit before insert on public.global_chat_reactions for each row execute function chat_internal.guard_reaction_insert();
drop trigger if exists trg_chat_reaction_limit on public.direct_message_reactions;
create trigger trg_chat_reaction_limit before insert on public.direct_message_reactions for each row execute function chat_internal.guard_reaction_insert();
