alter table chat_internal.presence_heartbeat add column if not exists activity text check(activity in ('Songwriting','Recording','Rehearsing','Tour planning','Performing','Travelling','Learning'));
create or replace function public.chat_presence_activity(p_profile uuid,p_activity text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or p_profile is distinct from public.current_profile_id() then return false; end if;
 if p_activity is not null and p_activity not in ('Songwriting','Recording','Rehearsing','Tour planning','Performing','Travelling','Learning') then return false; end if;
 update chat_internal.presence_heartbeat h set activity=case when exists(select 1 from public.profile_privacy_settings s where s.profile_id=p_profile and s.activity_visibility in ('public','friends')) then p_activity else null end where h.profile_id=p_profile and h.seen_at>now()-interval '2 minutes';
 return found;
end $$;
create or replace function public.chat_visible_activity(p_viewer uuid) returns table(profile_id uuid,activity text) language sql stable security definer set search_path='' as $$
select v.profile_id,h.activity from public.chat_visible_presence(p_viewer) v join chat_internal.presence_heartbeat h on h.profile_id=v.profile_id join public.profile_privacy_settings s on s.profile_id=v.profile_id
where p_viewer=public.current_profile_id() and h.activity is not null and (s.activity_visibility='public' or (s.activity_visibility='friends' and v.is_friend));
$$;
revoke all on function public.chat_presence_activity(uuid,text),public.chat_visible_activity(uuid) from public,anon,authenticated;
grant execute on function public.chat_presence_activity(uuid,text),public.chat_visible_activity(uuid) to authenticated;
