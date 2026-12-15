-- Explicit authenticated education reward claims, not passive university attendance.
create function public.ingest_npc_industry_education_activity()
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 insert into public.npc_industry_player_activity(user_id,action_kind,event_id,recorded_at)
 select p.user_id,'education_completed',c.id,c.claimed_at
 from public.education_video_reward_claims c
 join public.profiles p on p.id=c.profile_id
 join auth.users u on u.id=p.user_id
 where c.xp_awarded>0 and c.claimed_at>=statement_timestamp()-interval '30 days'
 and c.claimed_at<=statement_timestamp() and not coalesce(u.is_anonymous,false)
 and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text='user')
 and not exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role::text<>'user')
 on conflict(user_id,action_kind,event_id) do nothing;
 get diagnostics n=row_count; return n;
end;
$$;
revoke all on function public.ingest_npc_industry_education_activity() from public,anon,authenticated,service_role;
comment on function public.ingest_npc_industry_education_activity() is 'Trusted database batch of authenticated video reward claims. Evidence of interaction, not proof of video viewing. Excludes automatic attendance. Partial coverage only.';
