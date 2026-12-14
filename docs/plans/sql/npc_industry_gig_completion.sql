create table public.npc_industry_gig_results (
 plan_id uuid primary key references public.npc_industry_gig_tickets(plan_id),
 country_code text not null check(country_code ~ '^[A-Z]{2}$'),
 capacity integer not null check(capacity>0),
 tickets_sold integer not null check(tickets_sold between 0 and capacity),
 attendance integer not null check(attendance between 0 and tickets_sold),
 quality integer not null check(quality between 0 and 100),
 engagement integer not null check(engagement between 0 and 100),
 fan_gain integer not null check(fan_gain between 0 and attendance),
 fame_gain integer not null check(fame_gain between 0 and 20),
 completed_at timestamptz not null default now()
);
alter table public.npc_industry_gig_results enable row level security;
revoke all on public.npc_industry_gig_results from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_gig_results to service_role;
create function public.complete_npc_industry_gig(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; a public.npc_industry_artists%rowtype; q public.npc_industry_gig_proposals%rowtype; t public.npc_industry_gig_tickets%rowtype; v public.venues%rowtype; market text; variation numeric; quality_score integer; crowd integer; engagement_score integer; new_fans integer;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'gig' then return false; end if;
 if exists(select 1 from public.npc_industry_gig_results where plan_id=p.id) then return true; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 if p.status<>'committed' or p.scheduled_at+interval '2 hours'>statement_timestamp() then return false; end if;
 select * into q from public.npc_industry_gig_proposals where plan_id=p.id;
 if not found or q.starts_at<>p.scheduled_at then return false; end if;
 select * into t from public.npc_industry_gig_tickets where plan_id=p.id;
 if not found or t.capacity<>q.capacity then return false; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or p.scheduled_at<a.career_started_at or p.scheduled_at>=a.career_started_at+a.max_career_days*interval '24 hours' then return false; end if;
 select * into v from public.venues where id=q.venue_id;
 if not found or v.capacity is distinct from q.capacity then return false; end if;
 if exists(select 1 from public.gigs g where g.venue_id=q.venue_id and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date and g.status is distinct from 'cancelled') then return false; end if;
 select cm.country_code into market from public.cities c join public.npc_industry_chart_countries cm on cm.country=c.country join public.npc_industry_markets m on m.country_code=cm.country_code and m.artist_id=a.id where c.id=v.city_id;
 if market is null then return false; end if;
 variation:=(('x'||substr(md5(p.id::text),1,8))::bit(32)::bigint)::numeric/4294967295;
 quality_score:=round(greatest(0,least(100,0.72*a.current_skill+12*least(1,extract(epoch from p.scheduled_at-a.career_started_at)/315360000)+5+6+(variation-0.5)*12)))::integer;
 crowd:=floor(t.tickets_sold*(0.88+0.12*variation))::integer;
 engagement_score:=case when crowd=0 then 0 else round(least(100,quality_score*0.8+crowd::numeric/q.capacity*20))::integer end;
 new_fans:=least(crowd,floor(crowd*greatest(0,(engagement_score-40)::numeric/60)*0.05)::integer);
 insert into public.npc_industry_gig_results(plan_id,country_code,capacity,tickets_sold,attendance,quality,engagement,fan_gain,fame_gain)
 values(p.id,market,q.capacity,t.tickets_sold,crowd,quality_score,engagement_score,new_fans,least(20,new_fans/10));
 update public.npc_industry_plans set status='completed' where id=p.id;
 return true;
end;
$$;
revoke all on function public.complete_npc_industry_gig(uuid) from public,anon,authenticated;
grant execute on function public.complete_npc_industry_gig(uuid) to service_role;
comment on function public.complete_npc_industry_gig(uuid) is 'Internal simulated completion after two hours. Neutral venue quality/fatigue, MD5 seeded variation. Requires prior ticket processing; does not apply fan, fame or skill awards or change canonical gigs.';
