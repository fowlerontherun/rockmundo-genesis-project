create schema if not exists chat_internal;
create table if not exists chat_internal.presence_heartbeat (
 profile_id uuid primary key references public.profiles(id) on delete cascade,
 seen_at timestamptz not null default now()
);
alter table chat_internal.presence_heartbeat enable row level security;
revoke all on chat_internal.presence_heartbeat from public, anon, authenticated;
create or replace function public.chat_presence_heartbeat(p_profile uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.profiles p where p.id=p_profile and p.user_id=auth.uid() and p.died_at is null) then raise exception 'invalid profile'; end if;
 if exists(select 1 from public.profile_privacy_settings s where s.profile_id=p_profile and s.online_status_visibility in ('public','friends') and s.profile_visibility <> 'private') then
 insert into chat_internal.presence_heartbeat(profile_id,seen_at) values(p_profile,now()) on conflict(profile_id) do update set seen_at=excluded.seen_at where chat_internal.presence_heartbeat.seen_at < now()-interval '25 seconds';
 else delete from chat_internal.presence_heartbeat where profile_id=p_profile;
 end if;
end $$;
create or replace function public.chat_visible_presence(p_viewer uuid) returns table(profile_id uuid, display_name text, avatar_url text, is_friend boolean)
language sql stable security definer set search_path='' as $$
select p.id,coalesce(nullif(p.display_name,''),p.username,'Player')::text,p.avatar_url,f.is_friend
from chat_internal.presence_heartbeat h join public.profiles p on p.id=h.profile_id
join public.profile_privacy_settings s on s.profile_id=p.id
cross join lateral (select exists(select 1 from public.friendships x where x.status='accepted' and ((x.requestor_id=p_viewer and x.addressee_id=p.id) or (x.addressee_id=p_viewer and x.requestor_id=p.id))) as is_friend) f
where auth.uid() is not null and exists(select 1 from public.profiles v where v.id=p_viewer and v.user_id=auth.uid() and v.died_at is null)
and p.user_id<>auth.uid() and p.died_at is null and h.seen_at>now()-interval '2 minutes'
and (s.online_status_visibility='public' or (s.online_status_visibility='friends' and f.is_friend))
and (s.profile_visibility='public' or (s.profile_visibility='friends' and f.is_friend))
and not exists(select 1 from public.player_blocks b where b.removed_at is null and ((b.blocker_id=p_viewer and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=p_viewer)))
and not exists(select 1 from public.profile_mutes m where m.viewer_profile_id=p_viewer and m.target_profile_id=p.id and m.removed_at is null and (m.mute_until is null or m.mute_until>now()))
order by f.is_friend desc,p.id limit 100;
$$;
revoke all on function public.chat_presence_heartbeat(uuid),public.chat_visible_presence(uuid) from public,anon,authenticated;
grant execute on function public.chat_presence_heartbeat(uuid),public.chat_visible_presence(uuid) to authenticated;
