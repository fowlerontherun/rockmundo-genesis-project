create schema if not exists chat_internal;
create or replace function chat_internal.notify_direct_conversation_message() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.conversation_id is null or new.recipient_profile_id is null then return new; end if;
 if new.sender_profile_id is distinct from public.current_profile_id() then return new; end if;
 insert into public.notifications(user_id,profile_id,category,type,title,message,action_path,metadata)
 select p.user_id,p.id,'social','direct_message','New private message','You have a new RockMundo message.','/mobile/chat?room=friends',jsonb_build_object('conversation_id',new.conversation_id,'message_id',new.id)
 from public.conversation_participants cp join public.profiles p on p.id=cp.profile_id
 where cp.conversation_id=new.conversation_id and cp.profile_id=new.recipient_profile_id and cp.left_at is null
 and (cp.muted_until is null or cp.muted_until<=now()) and p.died_at is null
 and not public.are_profiles_blocked(new.sender_profile_id,p.id) and not public.is_profile_muted(p.id,new.sender_profile_id)
 and exists(select 1 from public.conversation_participants mine where mine.conversation_id=new.conversation_id and mine.profile_id=new.sender_profile_id and mine.left_at is null)
 and exists(select 1 from public.conversations c where c.id=new.conversation_id and c.type='direct' and not c.is_closed);
 return new;
exception when others then
 raise warning 'Direct conversation notification failed: %',sqlstate;
 return new;
end $$;
revoke all on function chat_internal.notify_direct_conversation_message() from public,anon,authenticated;
drop trigger if exists trg_chat_direct_notification on public.direct_messages;
create trigger trg_chat_direct_notification after insert on public.direct_messages for each row execute function chat_internal.notify_direct_conversation_message();
