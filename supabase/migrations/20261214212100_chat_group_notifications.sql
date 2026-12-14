-- Only canonical group messages; no raw group history or message body in notifications.
create or replace function chat_internal.notify_group_conversation_message() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_sender uuid:=public.current_profile_id(); v_user uuid; v_authoritative boolean;
begin
 if auth.uid() is null or new.conversation_id is null or new.recipient_profile_id is not null or v_sender is distinct from new.sender_profile_id then return new; end if;
 select c.membership_source='authoritative' into v_authoritative from public.conversations c where c.id=new.conversation_id and c.type='group' and not c.is_closed;
 if not found then return new; end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=new.conversation_id and cp.profile_id=v_sender and cp.left_at is null) then return new; end if;
 if v_authoritative then perform public._sync_authoritative_conversation_members(new.conversation_id); end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=new.conversation_id and cp.profile_id=v_sender and cp.left_at is null) then return new; end if;
 select p.user_id into v_user from public.profiles p where p.id=v_sender;
 -- Serialize group alert creation and coalesce bursts per recipient and conversation.
 perform pg_advisory_xact_lock(hashtextextended('group-chat-alert:'||new.conversation_id::text,0));
 insert into public.notifications(user_id,profile_id,category,type,title,message,action_path,metadata)
 select p.user_id,p.id,'social','direct_message','New group message','You have a new RockMundo group message.','/mobile/conversation/group-'||new.conversation_id::text,jsonb_build_object('conversation_id',new.conversation_id,'message_id',new.id,'group_chat',true)
 from public.conversation_participants cp join public.profiles p on p.id=cp.profile_id
 where cp.conversation_id=new.conversation_id and cp.left_at is null and cp.profile_id<>v_sender and p.user_id<>v_user and p.died_at is null
 and (cp.muted_until is null or cp.muted_until<=now())
 and not public.are_profiles_blocked(v_sender,p.id) and not public.is_profile_muted(p.id,v_sender)
 and not exists(select 1 from public.notifications n where n.profile_id=p.id and n.type='direct_message' and n.metadata->>'conversation_id'=new.conversation_id::text and n.created_at>now()-interval '2 minutes')
 order by cp.profile_id limit 100;
 return new;
exception when others then
 raise warning 'Group conversation notification failed: %',sqlstate;
 return new;
end $$;
revoke all on function chat_internal.notify_group_conversation_message() from public,anon,authenticated;
drop trigger if exists trg_chat_group_notification on public.direct_messages;
create trigger trg_chat_group_notification after insert on public.direct_messages for each row execute function chat_internal.notify_group_conversation_message();
