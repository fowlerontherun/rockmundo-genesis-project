create or replace function public.chat_group_reactions(p_conversation uuid,p_messages uuid[])
returns table(message_id uuid,profile_id uuid,emoji text) language plpgsql security definer set search_path='' as $$
declare v_me uuid:=public.current_profile_id(); v_authoritative boolean;
begin
 if auth.uid() is null or v_me is null or coalesce(cardinality(p_messages),0)>100 then return; end if;
 select c.membership_source='authoritative' into v_authoritative from public.conversations c where c.id=p_conversation and c.type='group';
 if not found or not exists(select 1 from public.conversation_participants cp where cp.conversation_id=p_conversation and cp.profile_id=v_me and cp.left_at is null) then return; end if;
 if v_authoritative then perform public._sync_authoritative_conversation_members(p_conversation); end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=p_conversation and cp.profile_id=v_me and cp.left_at is null) then return; end if;
 return query select r.message_id,r.profile_id,r.emoji from public.direct_message_reactions r join public.direct_messages m on m.id=r.message_id
 where m.conversation_id=p_conversation and m.recipient_profile_id is null and m.id=any(p_messages)
 and not public.are_profiles_blocked(v_me,m.sender_profile_id) and not public.is_profile_muted(v_me,m.sender_profile_id)
 and not public.are_profiles_blocked(v_me,r.profile_id) and not public.is_profile_muted(v_me,r.profile_id)
 and exists(select 1 from public.conversation_participants cp where cp.conversation_id=p_conversation and cp.profile_id=r.profile_id and cp.left_at is null)
 order by r.message_id,r.profile_id,r.emoji;
end $$;
create or replace function public.chat_set_group_reaction(p_conversation uuid,p_message uuid,p_emoji text,p_enabled boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_me uuid:=public.current_profile_id();v_authoritative boolean;
begin
 if auth.uid() is null or v_me is null or p_enabled is null or p_emoji is null or p_emoji not in ('🔥','🤘','👏','❤️','🎸','😂') then return false; end if;
 select c.membership_source='authoritative' into v_authoritative from public.conversations c where c.id=p_conversation and c.type='group' and not c.is_closed;
 if not found or not exists(select 1 from public.conversation_participants cp where cp.conversation_id=p_conversation and cp.profile_id=v_me and cp.left_at is null) then return false; end if;
 if v_authoritative then perform public._sync_authoritative_conversation_members(p_conversation); end if;
 if not exists(select 1 from public.conversation_participants cp where cp.conversation_id=p_conversation and cp.profile_id=v_me and cp.left_at is null) then return false; end if;
 if not exists(select 1 from public.direct_messages m where m.id=p_message and m.conversation_id=p_conversation and m.recipient_profile_id is null and not public.are_profiles_blocked(v_me,m.sender_profile_id) and not public.is_profile_muted(v_me,m.sender_profile_id)) then return false; end if;
 if p_enabled then insert into public.direct_message_reactions(message_id,profile_id,emoji) values(p_message,v_me,p_emoji) on conflict do nothing;
 else delete from public.direct_message_reactions r where r.message_id=p_message and r.profile_id=v_me and r.emoji=p_emoji; end if;
 return true;
end $$;
revoke all on function public.chat_group_reactions(uuid,uuid[]),public.chat_set_group_reaction(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.chat_group_reactions(uuid,uuid[]),public.chat_set_group_reaction(uuid,uuid,text,boolean) to authenticated;
