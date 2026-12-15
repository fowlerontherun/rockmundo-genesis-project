create table if not exists chat_internal.mention_delivery (
 sender_user_id uuid not null, recipient_profile_id uuid not null,
 created_at timestamptz not null default now()
);
alter table chat_internal.mention_delivery enable row level security;
revoke all on chat_internal.mention_delivery from public,anon,authenticated;
create index if not exists mention_delivery_sender_recent on chat_internal.mention_delivery(sender_user_id,created_at desc);
create or replace function chat_internal.notify_chat_mentions() returns trigger
language plpgsql security definer set search_path='' as $$
declare target record; sender_name text;
begin
 if auth.uid() is null or new.user_id is distinct from auth.uid() or new.profile_id is distinct from public.current_profile_id() or new.profile_id is null or length(new.message)>500 or position('@[' in new.message)=0 then return new; end if;
 if new.channel not in ('world','help','recruit') then return new; end if;
 select coalesce(nullif(p.display_name,''),p.username,'A player') into sender_name from public.profiles p where p.id=new.profile_id and p.user_id=auth.uid() and p.died_at is null;
 if not found then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chat-mention:'||new.user_id::text,0));
 for target in
 select distinct p.id,p.user_id from pg_catalog.regexp_matches(new.message,$re$@\[[^]\r\n]+\]\(([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\)$re$,'g') as m(parts)
 join public.profiles p on p.id=(m.parts[1])::uuid
 where p.user_id is not null and p.user_id<>new.user_id and p.died_at is null
 and exists(select 1 from public.global_chat c where c.channel=new.channel and c.profile_id=p.id and c.created_at>now()-interval '30 days')
 and not public.are_profiles_blocked(p.id,new.profile_id)
 and not public.is_profile_muted(p.id,new.profile_id)
 order by p.id limit 3
 loop
 if (select count(*) from chat_internal.mention_delivery d where d.sender_user_id=new.user_id and d.created_at>now()-interval '1 hour')>=10 then exit; end if;
 if exists(select 1 from chat_internal.mention_delivery d where d.sender_user_id=new.user_id and d.recipient_profile_id=target.id and d.created_at>now()-interval '5 minutes') then continue; end if;
 insert into public.notifications(user_id,profile_id,category,type,title,message,metadata)
 values(target.user_id,target.id,'social','info','Chat mention',sender_name||' mentioned you in game chat.',jsonb_build_object('chat_message_id',new.id,'profile_id',target.id));
 insert into chat_internal.mention_delivery(sender_user_id,recipient_profile_id) values(new.user_id,target.id);
 end loop;
 return new;
exception when others then raise warning 'chat mention notification failed: %',sqlstate; return new;
end $$;
revoke all on function chat_internal.notify_chat_mentions() from public,anon,authenticated;
