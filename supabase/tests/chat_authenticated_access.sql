-- Run as database owner on a migrated database with ordinary player fixtures.
-- No player identities are returned and no persistent data is written.
begin read only;
do $test$
declare u uuid; me uuid; foreign_profile uuid; foreign_band uuid; foreign_conversation uuid; foreign_notification uuid; denied boolean:=false; results jsonb:='{}';
begin
 select p.user_id,p.id into u,me from public.profiles p
 where p.died_at is null and p.user_id is not null
 and not public.has_role(p.user_id,'admin'::public.app_role) and not public.has_role(p.user_id,'moderator'::public.app_role)
 and p.id=(select x.id from public.profiles x where x.user_id=p.user_id and x.died_at is null order by coalesce(x.is_active,false) desc,x.updated_at desc nulls last,x.created_at desc,x.id limit 1)
 order by p.id limit 1;
 if u is null then raise exception 'No ordinary player fixture'; end if;
 select id into foreign_profile from public.profiles where user_id<>u and died_at is null limit 1;
 select b.id into foreign_band from public.bands b where b.leader_id is distinct from me and not exists(select 1 from public.band_members bm where bm.band_id=b.id and bm.profile_id=me and bm.member_status='active') limit 1;
 select c.id into foreign_conversation from public.conversations c where not exists(select 1 from public.conversation_participants cp where cp.conversation_id=c.id and cp.profile_id=me and cp.left_at is null) limit 1;
 select n.id into foreign_notification from public.notifications n where n.user_id<>u and (n.type='direct_message' or n.metadata ? 'chat_message_id') limit 1;
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 execute 'set local role authenticated';
 if current_user<>'authenticated' or auth.uid() is distinct from u or public.current_profile_id() is distinct from me then raise exception 'Role or profile mismatch'; end if;
 if not public.caller_can_use_chat_channel('world') or public.caller_can_use_chat_channel('invalid-channel') or public.caller_can_use_chat_channel('band:invalid') then raise exception 'Channel authorization failed'; end if;
 if foreign_band is not null and public.caller_can_use_chat_channel('band:'||foreign_band::text) then raise exception 'Foreign band channel allowed'; end if;
 if foreign_profile is not null and exists(select 1 from public.chat_visible_presence(foreign_profile)) then raise exception 'Foreign presence viewer allowed'; end if;
 if foreign_conversation is not null then
  begin perform public.get_conversation_messages_v2(foreign_conversation,1,null); exception when raise_exception then if sqlerrm='conversation_not_found' then denied:=true; else raise; end if; end;
  if not denied then raise exception 'Foreign conversation history allowed'; end if;
  if exists(select 1 from public.conversation_participants where conversation_id=foreign_conversation and profile_id<>me) then raise exception 'Foreign participant rows exposed'; end if;
  if exists(select 1 from public.direct_messages where conversation_id=foreign_conversation) then raise exception 'Foreign message rows exposed'; end if;
 end if;
 if foreign_notification is not null and public.can_read_chat_notification(foreign_notification) then raise exception 'Foreign notification allowed'; end if;
 denied:=false;
 begin perform public.get_moderation_report_queue(null,1); exception when raise_exception then if sqlerrm='Not authorised' then denied:=true; else raise; end if; end;
 if not denied then raise exception 'Ordinary player can access moderator queue'; end if;
 results:=jsonb_build_object('authenticated_role','pass','active_profile','pass','public_and_invalid_channels','pass','foreign_band',case when foreign_band is null then 'skip: no fixture' else 'pass' end,'foreign_presence',case when foreign_profile is null then 'skip: no fixture' else 'pass' end,'foreign_history_and_raw_rows',case when foreign_conversation is null then 'skip: no fixture' else 'pass' end,'foreign_notification',case when foreign_notification is null then 'skip: no fixture' else 'pass' end,'moderation_queue','pass');
 execute 'reset role';
 perform set_config('chat_test.results',results::text,true);
end $test$;
select current_setting('chat_test.results')::jsonb as results;
rollback;
