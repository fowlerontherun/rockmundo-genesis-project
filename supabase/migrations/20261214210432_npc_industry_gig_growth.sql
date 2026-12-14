create table public.npc_industry_gig_growth_awards (
 plan_id uuid primary key references public.npc_industry_gig_results(plan_id),
 artist_id uuid not null references public.npc_industry_artists(id),
 country_code text not null,
 fans_awarded bigint not null check(fans_awarded>=0),
 fame_awarded integer not null check(fame_awarded between 0 and 20),
 skill_awarded integer not null check(skill_awarded between 0 and 1),
 awarded_at timestamptz not null default now(),
 foreign key(artist_id,country_code) references public.npc_industry_markets(artist_id,country_code)
);
alter table public.npc_industry_gig_growth_awards enable row level security;
revoke all on public.npc_industry_gig_growth_awards from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_gig_growth_awards to service_role;
create function public.apply_npc_industry_gig_growth(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; a public.npc_industry_artists%rowtype; g public.npc_industry_gig_results%rowtype; m public.npc_industry_markets%rowtype; fg bigint; fm integer; sk integer:=0;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' then return false; end if;
 if exists(select 1 from public.npc_industry_gig_growth_awards where plan_id=p.id) then return true; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 if p.status<>'completed' or p.scheduled_at>statement_timestamp() then return false; end if;
 select * into g from public.npc_industry_gig_results where plan_id=p.id;
 if not found then return false; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or statement_timestamp()>=a.career_started_at+a.max_career_days*interval '24 hours' then return false; end if;
 select * into m from public.npc_industry_markets where artist_id=a.id and country_code=g.country_code for update;
 if not found then return false; end if;
 fg:=least(g.fan_gain::bigint,9223372036854775807::bigint-m.fans);
 fm:=least(g.fame_gain,10000-a.fame);
 if g.attendance>0 then
  sk:=public.award_npc_industry_skill(p.id);
 else
  insert into public.npc_industry_skill_awards(plan_id,artist_id,skill_before,skill_after)
  values(p.id,a.id,a.current_skill,a.current_skill) on conflict(plan_id) do nothing;
  select skill_after-skill_before into sk from public.npc_industry_skill_awards where plan_id=p.id;
 end if;
 update public.npc_industry_markets set fans=fans+fg where artist_id=a.id and country_code=g.country_code;
 update public.npc_industry_artists set fame=fame+fm where id=a.id;
 insert into public.npc_industry_gig_growth_awards(plan_id,artist_id,country_code,fans_awarded,fame_awarded,skill_awarded)
 values(p.id,a.id,g.country_code,fg,fm,sk);
 return true;
end;
$$;
revoke all on function public.apply_npc_industry_gig_growth(uuid) from public,anon,authenticated;
grant execute on function public.apply_npc_industry_gig_growth(uuid) to service_role;
comment on function public.apply_npc_industry_gig_growth(uuid) is 'Atomic one-time regional fan and fame rewards; shares existing skill award ledger. Invoke before retirement processing. No player rewards.';
