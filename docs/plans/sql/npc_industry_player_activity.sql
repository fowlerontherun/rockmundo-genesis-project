create table public.npc_industry_player_activity (
 user_id uuid not null references auth.users(id) on delete cascade,
 action_kind text not null check(action_kind in ('songwriting_completed','recording_completed','gig_completed','release_published','education_completed','practice_completed','travel_completed','busking_completed')),
 event_id uuid not null,
 recorded_at timestamptz not null default statement_timestamp(),
 primary key(user_id,action_kind,event_id)
);
create index npc_industry_player_activity_time_idx on public.npc_industry_player_activity(recorded_at,user_id);
alter table public.npc_industry_player_activity enable row level security;
revoke all on public.npc_industry_player_activity from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_player_activity to service_role;
create function public.record_npc_industry_player_activity(p_user uuid,p_kind text,p_event uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_user is null or p_event is null or p_kind is null or p_kind not in ('songwriting_completed','recording_completed','gig_completed','release_published','education_completed','practice_completed','travel_completed','busking_completed') then return false; end if;
 if not exists(select 1 from public.user_roles r where r.user_id=p_user and r.role::text='user') or exists(select 1 from public.user_roles r where r.user_id=p_user and r.role::text<>'user') or not exists(select 1 from public.profiles p where p.user_id=p_user) then return false; end if;
 insert into public.npc_industry_player_activity(user_id,action_kind,event_id) values(p_user,p_kind,p_event)
 on conflict(user_id,action_kind,event_id) do nothing;
 return true;
end;
$$;
revoke all on function public.record_npc_industry_player_activity(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.record_npc_industry_player_activity(uuid,text,uuid) to service_role;
comment on table public.npc_industry_player_activity is 'Server-only completion event ledger; callers must validate authoritative settled gameplay and actual player participation. No client telemetry, no retroactive import. Not sufficient for verified snapshots until coverage and account eligibility are audited.';
comment on function public.record_npc_industry_player_activity(uuid,text,uuid) is 'Trusted server adapter only; never forward unvalidated client arguments. Idempotent per account, action and canonical event UUID.';
