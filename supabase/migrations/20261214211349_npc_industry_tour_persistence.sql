create table public.npc_industry_tours (
 plan_id uuid primary key references public.npc_industry_plans(id),
 starts_at timestamptz not null,
 ends_at timestamptz not null check(ends_at>starts_at),
 date_count integer not null check(date_count between 2 and 30),
 consecutive_gigs integer not null check(consecutive_gigs between 1 and 7),
 rest_days integer not null check(rest_days between 1 and 14),
 created_at timestamptz not null default now()
);
create table public.npc_industry_tour_dates (
 tour_plan_id uuid not null references public.npc_industry_tours(plan_id),
 gig_plan_id uuid not null unique references public.npc_industry_gig_proposals(plan_id),
 position integer not null check(position between 1 and 30),
 primary key(tour_plan_id,position)
);
alter table public.npc_industry_tours enable row level security;
alter table public.npc_industry_tour_dates enable row level security;
revoke all on public.npc_industry_tours,public.npc_industry_tour_dates from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_tours,public.npc_industry_tour_dates to service_role;
create function public.register_npc_industry_tour(p_plan uuid,p_gigs uuid[],p_consecutive integer,p_rest integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; a public.npc_industry_artists%rowtype; g record; n integer; first_at timestamptz; last_at timestamptz; streak integer:=0; factor integer; fraction numeric;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'tour' then return false; end if;
 if exists(select 1 from public.npc_industry_tours where plan_id=p.id) then
 return exists(select 1 from public.npc_industry_tours t where t.plan_id=p.id and t.consecutive_gigs=p_consecutive and t.rest_days=p_rest and p_gigs=(select array_agg(d.gig_plan_id order by d.position) from public.npc_industry_tour_dates d where d.tour_plan_id=p.id));
 end if;
 if not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 n:=cardinality(p_gigs);
 if p.status<>'proposed' or n is null or n not between 2 and 30 or p_consecutive is null or p_consecutive not between 1 and 7 or p_rest is null or p_rest not between 1 and 14 or array_ndims(p_gigs)<>1 or array_lower(p_gigs,1)<>1 or (select count(distinct x) from unnest(p_gigs) x)<>n then return false; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null then return false; end if;
 for g in select x.ord, gp.id,gp.artist_id,gp.kind,gp.status,gp.scheduled_at,q.starts_at,v.city_id from unnest(p_gigs) with ordinality x(id,ord) left join public.npc_industry_plans gp on gp.id=x.id left join public.npc_industry_gig_proposals q on q.plan_id=gp.id left join public.venues v on v.id=q.venue_id order by x.ord loop
 if g.id is null or g.artist_id<>a.id or g.kind<>'gig' or g.status<>'proposed' or g.starts_at is null or g.city_id is null or g.starts_at<>g.scheduled_at or g.starts_at<statement_timestamp()+interval '48 hours' or g.starts_at<a.career_started_at or g.starts_at+interval '2 hours'>=a.career_started_at+a.max_career_days*interval '24 hours' or exists(select 1 from public.npc_industry_tour_dates d where d.gig_plan_id=g.id) then return false; end if;
 if first_at is null then first_at:=g.starts_at; end if;
 if last_at is not null then
 if g.starts_at<last_at+interval '24 hours' then return false; end if;
 if streak>=p_consecutive and g.starts_at<last_at+interval '2 hours'+p_rest*interval '24 hours' then return false; end if;
 if g.starts_at>=last_at+interval '2 hours'+p_rest*interval '24 hours' then streak:=0; end if;
 end if;
 last_at:=g.starts_at; streak:=streak+1;
 end loop;
 if p.scheduled_at<>first_at or last_at>statement_timestamp()+interval '90 days' then return false; end if;
 fraction:=extract(epoch from first_at-a.career_started_at)/(a.max_career_days::numeric*86400);
 factor:=case when fraction>=0.9 then 4 when fraction>=0.75 then 3 when fraction>=0.5 then 2 else 1 end;
 if a.last_tour_at is not null and first_at<a.last_tour_at+a.tour_frequency_days*factor*interval '24 hours' then return false; end if;
 if exists(select 1 from public.npc_industry_tours t join public.npc_industry_plans tp on tp.id=t.plan_id where tp.artist_id=a.id and tp.status not in ('failed','cancelled') and t.starts_at<last_at+interval '2 hours' and t.ends_at>first_at) then return false; end if;
 if exists(select 1 from public.npc_industry_plans gp where gp.artist_id=a.id and gp.kind='gig' and gp.status='committed' and gp.scheduled_at>=first_at-interval '24 hours' and gp.scheduled_at<last_at+interval '24 hours' and not(gp.id=any(p_gigs))) then return false; end if;
 insert into public.npc_industry_tours(plan_id,starts_at,ends_at,date_count,consecutive_gigs,rest_days) values(p.id,first_at,last_at+interval '2 hours',n,p_consecutive,p_rest);
 insert into public.npc_industry_tour_dates(tour_plan_id,gig_plan_id,position) select p.id,x.id,x.ord::integer from unnest(p_gigs) with ordinality x(id,ord);
 return true;
end;
$$;
revoke all on function public.register_npc_industry_tour(uuid,uuid[],integer,integer) from public,anon,authenticated;
grant execute on function public.register_npc_industry_tour(uuid,uuid[],integer,integer) to service_role;
comment on function public.register_npc_industry_tour(uuid,uuid[],integer,integer) is 'Internal proposed itinerary only. Does not commit tour or gigs, reserve venues, update last_tour_at or validate authoritative travel routes; these are required before activation.';
