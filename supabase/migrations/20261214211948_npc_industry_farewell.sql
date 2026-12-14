create table public.npc_industry_farewell_tours (
 artist_id uuid primary key references public.npc_industry_artists(id),
 tour_plan_id uuid not null unique references public.npc_industry_tours(plan_id),
 designated_at timestamptz not null default now()
);
alter table public.npc_industry_farewell_tours enable row level security;
revoke all on public.npc_industry_farewell_tours from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_farewell_tours to service_role;
create function public.designate_npc_industry_farewell(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; a public.npc_industry_artists%rowtype; t public.npc_industry_tours%rowtype; expiry timestamptz;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'tour' then return false; end if;
 if exists(select 1 from public.npc_industry_farewell_tours where artist_id=p.artist_id) then return exists(select 1 from public.npc_industry_farewell_tours where tour_plan_id=p.id); end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) or p.status<>'committed' then return false; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 select * into t from public.npc_industry_tours where plan_id=p.id;
 if not found or not a.enabled or a.rights_status<>'approved' or a.retired_at is not null then return false; end if;
 expiry:=a.career_started_at+a.max_career_days*interval '24 hours';
 if t.starts_at<statement_timestamp() or t.starts_at<a.career_started_at+a.max_career_days*0.9*interval '24 hours' or t.ends_at>=expiry then return false; end if;
 if exists(select 1 from public.npc_industry_plans op where op.artist_id=a.id and op.id<>p.id and op.status='committed' and op.scheduled_at>=t.ends_at) then return false; end if;
 insert into public.npc_industry_farewell_tours(artist_id,tour_plan_id) values(a.id,p.id);
 return true;
end;
$$;
create or replace function public.process_npc_industry_retirements()
returns integer language plpgsql security invoker set search_path='' as $$
declare v_count integer;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 with retired as (
 update public.npc_industry_artists a set enabled=false,retired_at=statement_timestamp(),career_state='resting',next_activity_at=null
 where a.enabled and a.retired_at is null
 and (a.career_started_at+a.max_career_days*interval '24 hours'<=statement_timestamp() or exists(select 1 from public.npc_industry_farewell_tours f join public.npc_industry_tour_results tr on tr.plan_id=f.tour_plan_id where f.artist_id=a.id))
 and not exists(select 1 from public.npc_industry_plans p where p.artist_id=a.id and p.status='committed')
 returning a.id
 ), cancelled as (
 update public.npc_industry_plans p set status='cancelled' from retired r where p.artist_id=r.id and p.status='proposed' returning p.id
 )
 select count(*) into v_count from retired;
 return v_count;
end;
$$;
revoke all on function public.designate_npc_industry_farewell(uuid),public.process_npc_industry_retirements() from public,anon,authenticated;
grant execute on function public.designate_npc_industry_farewell(uuid),public.process_npc_industry_retirements() to service_role;
comment on table public.npc_industry_farewell_tours is 'One designated confirmed farewell tour per artist, beginning in final 10% of career. Retirement after settlement when no committed plans remain. Planner must separately prevent new commitments after farewell.';
