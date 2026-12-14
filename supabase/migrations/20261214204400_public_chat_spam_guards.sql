create or replace function chat_internal.guard_public_chat_insert() returns trigger language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=public.current_profile_id();
begin
 if auth.uid() is not null then
  if new.user_id is distinct from auth.uid() or v_actor is null or (new.profile_id is not null and new.profile_id is distinct from v_actor) then raise exception 'Invalid chat character'; end if;
  new.profile_id:=v_actor;
  if new.channel is null or not public.caller_can_use_chat_channel(new.channel::text) then raise exception 'Chat channel unavailable'; end if;
  new.created_at:=now();
  perform public._enforce_social_rate_limit('chat_message','global',v_actor,null,60,30,jsonb_build_object('channel',new.channel));
  if exists(select 1 from public.global_chat g where g.user_id=auth.uid() and g.channel=new.channel and g.created_at>now()-interval '5 seconds' and btrim(g.message)=btrim(new.message)) then raise exception 'Please wait before repeating the same message'; end if;
 end if;
 if new.message is null or new.message !~ '[^[:space:]]' or char_length(new.message)>500 then raise exception 'Chat message must contain 1 to 500 characters'; end if;
 return new;
end $$;
revoke all on function chat_internal.guard_public_chat_insert() from public,anon,authenticated;
drop trigger if exists trg_chat_public_insert_guard on public.global_chat;
create trigger trg_chat_public_insert_guard before insert on public.global_chat for each row execute function chat_internal.guard_public_chat_insert();
