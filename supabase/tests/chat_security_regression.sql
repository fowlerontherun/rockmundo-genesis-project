-- Read-only regression assertions for the deployed chat security boundaries.
do $test$
declare t text; f text;
begin
 foreach t in array array['public.direct_messages','public.global_chat_reactions','public.direct_message_reactions','public.chat_group_refresh_signals','public.mobile_push_devices','public.mobile_push_subscriptions','public.mobile_push_outbox','chat_internal.mention_delivery'] loop
  if has_table_privilege('anon',t,'SELECT') then raise exception 'Anonymous read: %',t; end if;
  if not exists(select 1 from pg_class where oid=to_regclass(t) and relrowsecurity) then raise exception 'RLS disabled: %',t; end if;
 end loop;
 foreach t in array array['public.mobile_push_devices','public.mobile_push_subscriptions','public.mobile_push_outbox','chat_internal.mention_delivery'] loop
  if has_any_column_privilege('authenticated',t,'SELECT,INSERT,UPDATE') or has_table_privilege('authenticated',t,'DELETE') then raise exception 'Private table exposed: %',t; end if;
 end loop;
 foreach f in array array['public.mobile_push_delivery_allowed(uuid,text)','public.enqueue_mobile_push_events()','public.claim_mobile_push_batch(integer)','chat_internal.notify_chat_mentions()','chat_internal.guard_account_chat_rate()'] loop
  if has_function_privilege('authenticated',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE') then raise exception 'Internal function exposed: %',f; end if;
 end loop;
 if has_any_column_privilege('authenticated','public.direct_messages','INSERT') then raise exception 'Raw DM insertion allowed'; end if;
 if has_column_privilege('authenticated','public.direct_messages','body','UPDATE') then raise exception 'Raw DM body update allowed'; end if;
 if has_table_privilege('authenticated','public.player_report_moderation_audit','UPDATE,DELETE,INSERT') then raise exception 'Audit modification allowed'; end if;
 if has_function_privilege('anon','public.get_moderation_report_queue(text,integer)','EXECUTE') then raise exception 'Anonymous moderation queue allowed'; end if;
 if not has_function_privilege('service_role','public.mobile_push_delivery_allowed(uuid,text)','EXECUTE') then raise exception 'Push worker access lost'; end if;
 if not has_function_privilege('authenticated','public.send_conversation_message(uuid,text,text,uuid)','EXECUTE') then raise exception 'Canonical send access lost'; end if;
 if (select count(*) from pg_trigger where tgname='aa_chat_account_rate' and tgenabled='O' and tgrelid in ('public.global_chat'::regclass,'public.direct_messages'::regclass,'public.global_chat_reactions'::regclass,'public.direct_message_reactions'::regclass))<>4 then raise exception 'Account rate protection missing'; end if;
 if not exists(select 1 from pg_trigger where tgname='notify_chat_mentions' and tgenabled='O' and tgrelid='public.global_chat'::regclass) then raise exception 'Mention trigger missing'; end if;
end
$test$;
select 'chat security catalog assertions passed' as result;
