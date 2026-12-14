create schema if not exists chat_internal;
revoke all on schema chat_internal from public, anon, authenticated;
create or replace function chat_internal.notify_chat_mentions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare target record; sender_name text;
begin
 if auth.uid() is null or new.user_id <> auth.uid() or new.profile_id is null or length(new.message)>500 or position('@[' in new.message)=0 then return new; end if;
 -- Restrict notifications to public rooms until recipient-specific band authorization is unified.
 if new.channel not in ('world','help','recruit') then return new; end if;
 select coalesce(nullif(p.display_name,''),p.username,'A player') into sender_name from public.profiles p where p.id=new.profile_id and p.user_id=auth.uid();
 if not found then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('chat-mention:'||new.user_id::text,0));
 for target in
 select distinct p.id,p.user_id from pg_catalog.regexp_matches(new.message,'@\[[^\]\r\n]+\]\(([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\)','g') as m(parts)
 join public.profiles p on p.id=(m.parts[1])::uuid
 where p.user_id is not null and p.user_id<>new.user_id
 and exists (select 1 from public.global_chat c where c.channel=new.channel and c.profile_id=p.id and c.created_at>now()-interval '30 days')
 and not exists (select 1 from public.player_blocks b where b.removed_at is null and ((b.blocker_id=p.id and b.blocked_id=new.profile_id) or (b.blocker_id=new.profile_id and b.blocked_id=p.id)))
 and not exists (select 1 from public.profile_mutes m where m.viewer_profile_id=p.id and m.target_profile_id=new.profile_id and m.removed_at is null and (m.mute_until is null or m.mute_until>now()))
 order by p.id limit 3
 loop
 if (select count(*) from public.notifications n where n.metadata->>'chat_sender_user_id'=new.user_id::text and n.created_at>now()-interval '1 hour')>=10 then exit; end if;
 if exists(select 1 from public.notifications n where n.profile_id=target.id and n.metadata->>'chat_sender_user_id'=new.user_id::text and n.created_at>now()-interval '5 minutes') then continue; end if;
 insert into public.notifications(user_id,profile_id,category,type,title,message,metadata)
 values(target.user_id,target.id,'social','info','Chat mention',sender_name||' mentioned you in game chat.',jsonb_build_object('chat_message_id',new.id,'chat_sender_user_id',new.user_id,'profile_id',target.id));
 end loop;
 return new;
exception when others then
 raise warning 'chat mention notification failed: %',sqlstate;
 return new;
end;
$$;
revoke all on function chat_internal.notify_chat_mentions() from public, anon, authenticated;
drop trigger if exists notify_chat_mentions on public.global_chat;
create trigger notify_chat_mentions after insert on public.global_chat for each row execute function chat_internal.notify_chat_mentions();
