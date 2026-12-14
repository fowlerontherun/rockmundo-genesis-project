alter table public.global_chat add column if not exists reply_to_id uuid;
create unique index if not exists global_chat_id_channel_uidx on public.global_chat(id, channel);
create index if not exists global_chat_reply_to_idx on public.global_chat(reply_to_id) where reply_to_id is not null;
do $$ begin
 if not exists (select 1 from pg_constraint where conrelid='public.global_chat'::regclass and conname='global_chat_reply_same_channel_fkey') then
 alter table public.global_chat add constraint global_chat_reply_same_channel_fkey foreign key (reply_to_id, channel) references public.global_chat(id, channel) on delete set null (reply_to_id);
 end if;
 if not exists (select 1 from pg_constraint where conrelid='public.global_chat'::regclass and conname='global_chat_reply_not_self') then
 alter table public.global_chat add constraint global_chat_reply_not_self check (reply_to_id is distinct from id);
 end if;
end $$;
