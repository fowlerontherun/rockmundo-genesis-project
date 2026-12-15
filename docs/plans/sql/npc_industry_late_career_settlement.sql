-- Settle valid historical commitments before retirement.
create or replace function public.apply_npc_industry_gig_growth(p_plan uuid)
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
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or p.scheduled_at<a.career_started_at or p.scheduled_at>=a.career_started_at+a.max_career_days*interval '24 hours' then return false; end if;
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
create or replace function public.award_npc_industry_skill(p_plan_id uuid)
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
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or p.scheduled_at<a.career_started_at or p.scheduled_at>=a.career_started_at+a.max_career_days*interval '24 hours' then return 0; end if;
 gain:=case p.kind when 'gig' then 1 when 'single' then 1 when 'album' then 2 when 'tour' then 2 else 0 end;
 result:=least(gain,a.max_skill-a.current_skill);
 insert into public.npc_industry_skill_awards(plan_id,artist_id,skill_before,skill_after) values(p.id,a.id,a.current_skill,a.current_skill+result);
 update public.npc_industry_artists set current_skill=current_skill+result where id=a.id;
 return result;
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
 and not exists(select 1 from public.npc_industry_plans p join public.npc_industry_gig_results g on g.plan_id=p.id where p.artist_id=a.id and p.status='completed' and (not exists(select 1 from public.npc_industry_gig_growth_awards x where x.plan_id=p.id) or not exists(select 1 from public.npc_industry_gig_finance x where x.plan_id=p.id)))
 returning a.id
 ), cancelled as (
 update public.npc_industry_plans p set status='cancelled' from retired r where p.artist_id=r.id and p.status='proposed' returning p.id
 )
 select count(*) into v_count from retired;
 return v_count;
end;
$$;
