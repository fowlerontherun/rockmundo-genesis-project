-- Only settled XP grants, not client-writable session status alone.
create function public.ingest_npc_industry_recording_activity()
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 insert into public.npc_industry_player_activity(user_id,action_kind,event_id,recorded_at)
 select p.user_id,'recording_completed',s.id,min(x.awarded_at)
 from public.recording_xp_grants x
 join public.recording_sessions s on s.id=x.session_id
 join public.profiles p on p.id=x.profile_id
 join auth.users u on u.id=p.user_id
 where s.status='completed' and s.completed_at is not null and s.completed_at<=statement_timestamp()
 and x.xp_amount>0 and x.awarded_at>=statement_timestamp()-interval '30 days' and x.awarded_at<=statement_timestamp()
 and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text<>'user')
 group by p.user_id,s.id
 on conflict(user_id,action_kind,event_id) do nothing;
 get diagnostics n=row_count; return n;
end;
$$;
revoke all on function public.ingest_npc_industry_recording_activity() from public,anon,authenticated,service_role;
comment on function public.ingest_npc_industry_recording_activity() is 'Trusted database batch; settled recording XP recipients only, deduplicated per account/session. Uses grant timestamp, not mutable completion timestamp. Partial coverage; does not authorize verified telemetry.';
