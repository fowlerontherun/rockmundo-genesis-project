create table public.npc_industry_gig_proposals (
 plan_id uuid primary key references public.npc_industry_plans(id),
 venue_id uuid not null references public.venues(id),
 starts_at timestamptz not null,
 capacity integer not null check(capacity>0),
 expected_attendance integer not null check(expected_attendance between 20 and capacity),
 created_at timestamptz not null default now(),
 unique(venue_id,starts_at)
);
alter table public.npc_industry_gig_proposals enable row level security;
revoke all on public.npc_industry_gig_proposals from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_gig_proposals to service_role;
create function public.propose_npc_industry_gig(p_plan uuid,p_venue uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; a public.npc_industry_artists%rowtype; v public.venues%rowtype; demand numeric; w timestamptz; n integer;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found then return false; end if;
 if exists(select 1 from public.npc_industry_gig_proposals where plan_id=p_plan) then return exists(select 1 from public.npc_industry_gig_proposals where plan_id=p_plan and venue_id=p_venue); end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 if p.kind<>'gig' or p.status<>'proposed' or p.scheduled_at<statement_timestamp()+interval '48 hours' then return false; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or p.scheduled_at<a.career_started_at or p.scheduled_at>=a.career_started_at+a.max_career_days*interval '24 hours' then return false; end if;
 select * into v from public.venues where id=p_venue;
 if not found or coalesce(v.capacity,0)<20 or coalesce(v.slots_per_day,0)<1 then return false; end if;
 select floor(m.fans::numeric*m.popularity*(0.02+0.08*a.fame/10000)) into demand
 from public.npc_industry_markets m join public.npc_industry_chart_countries cm on cm.country_code=m.country_code join public.cities c on c.country=cm.country
 where m.artist_id=a.id and c.id=v.city_id;
 if demand is null or demand<20 or v.capacity<demand*0.5 or v.capacity>demand*1.5 then return false; end if;
 -- Conservative preview: reject any noncancelled player gig on the same UTC day.
 if exists(select 1 from public.gigs g where g.venue_id=v.id and (g.scheduled_date at time zone 'UTC')::date=(p.scheduled_at at time zone 'UTC')::date and g.status is distinct from 'cancelled') then return false; end if;
 w:=date_trunc('week',p.scheduled_at at time zone 'UTC') at time zone 'UTC';
 select count(*) into n from public.npc_industry_gig_proposals q join public.npc_industry_plans qp on qp.id=q.plan_id where q.venue_id=v.id and q.starts_at>=w and q.starts_at<w+interval '168 hours' and qp.status not in ('failed','cancelled');
 if n>=floor(v.slots_per_day::numeric*7*0.2) then return false; end if;
 if exists(select 1 from public.npc_industry_gig_proposals q join public.npc_industry_plans qp on qp.id=q.plan_id where qp.artist_id=a.id and qp.status not in ('failed','cancelled') and abs(extract(epoch from q.starts_at-p.scheduled_at))<86400) then return false; end if;
 insert into public.npc_industry_gig_proposals(plan_id,venue_id,starts_at,capacity,expected_attendance)
 values(p.id,v.id,p.scheduled_at,v.capacity,least(demand,v.capacity)::integer) on conflict do nothing;
 return found;
end;
$$;
revoke all on function public.propose_npc_industry_gig(uuid,uuid) from public,anon,authenticated;
grant execute on function public.propose_npc_industry_gig(uuid,uuid) to service_role;
comment on table public.npc_industry_gig_proposals is 'Nonblocking internal proposals only. Never reserve a player slot or change canonical gigs. Revalidate actual local availability and demand before commitment.';
