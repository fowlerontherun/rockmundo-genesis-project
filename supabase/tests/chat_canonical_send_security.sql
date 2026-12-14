-- Read-only security regression assertions. Run against a migrated test database.
do $$begin
 if has_any_column_privilege('authenticated','public.direct_messages','INSERT') then raise exception 'client can insert direct messages'; end if;
 if has_table_privilege('anon','public.direct_messages','SELECT') then raise exception 'anonymous can read direct messages'; end if;
 if has_column_privilege('authenticated','public.direct_messages','body','UPDATE') then raise exception 'client can modify message body'; end if;
 if not has_function_privilege('authenticated','public.send_conversation_message(uuid,text,text,uuid)','EXECUTE') then raise exception 'canonical send unavailable'; end if;
 if has_table_privilege('anon','public.chat_group_refresh_signals','SELECT') or has_any_column_privilege('authenticated','public.chat_group_refresh_signals','INSERT') then raise exception 'group refresh signal permissions unsafe'; end if;
end$$;
