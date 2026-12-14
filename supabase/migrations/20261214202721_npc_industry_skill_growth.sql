create table public.npc_industry_skill_awards (
 plan_id uuid primary key references public.npc_industry_plans(id),
 artist_id uuid not null references public.npc_industry_artists(id),
 skill_before integer not null check(skill_before between 0 and 100),
 skill_after integer not null check(skill_after between skill_before and 100),
 awarded_at timestamptz not null default now()
);
alter table public.npc_industry_skill_awards enable row level security;
revoke all on public.npc_industry_skill_awards from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_skill_awards to service_role;
create function public.award_npc_industry_skill(p_plan_id uuid)
returns integer language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; a public.npc_industry_artists%rowtype; gain integer; result integer;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan_id for update;
 if not found then raise exception 'NPC plan not found'; end if;
 select skill_after-skill_before into result from public.npc_industry_skill_awards where plan_id=p_plan_id;
 if found then return result; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return 0; end if;
 if p.status<>'completed' or p.scheduled_at>statement_timestamp() then return 0; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or statement_timestamp()>=a.career_started_at+a.max_career_days*interval '24 hours' then return 0; end if;
 gain:=case p.kind when 'gig' then 1 when 'single' then 1 when 'album' then 2 when 'tour' then 2 else 0 end;
 result:=least(gain,a.max_skill-a.current_skill);
 insert into public.npc_industry_skill_awards(plan_id,artist_id,skill_before,skill_after) values(p.id,a.id,a.current_skill,a.current_skill+result);
 update public.npc_industry_artists set current_skill=current_skill+result where id=a.id;
 return result;
end;
$$;
revoke all on function public.award_npc_industry_skill(uuid) from public,anon,authenticated;
grant execute on function public.award_npc_industry_skill(uuid) to service_role;
