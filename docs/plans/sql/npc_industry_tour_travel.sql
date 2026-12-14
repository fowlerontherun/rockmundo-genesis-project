create table public.npc_industry_tour_travel (
 tour_plan_id uuid not null references public.npc_industry_tours(plan_id),
 destination_position integer not null check(destination_position between 2 and 30),
 route_id uuid not null references public.city_transport_routes(id),
 from_city_id uuid not null references public.cities(id),
 to_city_id uuid not null references public.cities(id),
 transport_type text not null,
 duration_hours numeric not null check(duration_hours>0 and duration_hours<=48),
 base_cost integer not null check(base_cost>=0),
 departure_at timestamptz not null,
 arrival_at timestamptz not null check(arrival_at>departure_at),
 primary key(tour_plan_id,destination_position),
 foreign key(tour_plan_id,destination_position) references public.npc_industry_tour_dates(tour_plan_id,position)
);
alter table public.npc_industry_tour_travel enable row level security;
revoke all on public.npc_industry_tour_travel from public,anon,authenticated,service_role;
grant select,insert on public.npc_industry_tour_travel to service_role;
create function public.confirm_npc_industry_tour(p_plan uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare p public.npc_industry_plans%rowtype; t public.npc_industry_tours%rowtype; a public.npc_industry_artists%rowtype; d record; route public.city_transport_routes%rowtype; previous_city uuid; previous_start timestamptz; streak integer:=0; depart timestamptz; arrive timestamptz; factor integer; fraction numeric; wait_hours numeric;
begin
 lock table public.npc_industry_plans in share row exclusive mode;
 select * into p from public.npc_industry_plans where id=p_plan for update;
 if not found or p.kind<>'tour' then return false; end if;
 if p.status='committed' then return true; end if;
 if p.status<>'proposed' or not exists(select 1 from public.npc_industry_config where singleton and enabled and not dry_run for update) then return false; end if;
 select * into t from public.npc_industry_tours where plan_id=p.id;
 if not found or t.starts_at<>p.scheduled_at or t.starts_at<statement_timestamp()+interval '48 hours' then return false; end if;
 select * into strict a from public.npc_industry_artists where id=p.artist_id for update;
 if not a.enabled or a.rights_status<>'approved' or a.retired_at is not null or t.starts_at<a.career_started_at or t.ends_at>=a.career_started_at+a.max_career_days*interval '24 hours' then return false; end if;
 fraction:=extract(epoch from t.starts_at-a.career_started_at)/(a.max_career_days::numeric*86400);
 factor:=case when fraction>=0.9 then 4 when fraction>=0.75 then 3 when fraction>=0.5 then 2 else 1 end;
 if a.last_tour_at is not null and t.starts_at<a.last_tour_at+a.tour_frequency_days*factor*interval '24 hours' then return false; end if;
 if exists(select 1 from public.npc_industry_plans op where op.artist_id=a.id and op.kind='tour' and op.id<>p.id and op.status='committed') then return false; end if;
 if (select count(*) from public.npc_industry_tour_dates where tour_plan_id=p.id)<>t.date_count then return false; end if;
 -- Subtransaction makes all child confirmations and travel records atomic.
 begin
 for d in select td.position,td.gig_plan_id,g.scheduled_at,g.artist_id,g.status,v.city_id from public.npc_industry_tour_dates td join public.npc_industry_plans g on g.id=td.gig_plan_id join public.npc_industry_gig_proposals q on q.plan_id=g.id join public.venues v on v.id=q.venue_id where td.tour_plan_id=p.id order by td.position loop
 if d.artist_id<>a.id or d.status<>'proposed' or d.city_id is null then raise exception using errcode='P7501',message='Invalid child gig'; end if;
 if previous_city is not null then
 depart:=previous_start+interval '2 hours';
 if streak>=t.consecutive_gigs then depart:=depart+t.rest_days*interval '24 hours'; streak:=0; end if;
 if d.city_id<>previous_city then
 -- Conservative waiting allowance: one full service interval; unknown frequencies excluded.
 select cr.* into route from public.city_transport_routes cr
 where cr.from_city_id=previous_city and cr.to_city_id=d.city_id and cr.duration_hours>0 and cr.duration_hours<=48 and cr.base_cost>=0
 and (lower(cr.frequency) in ('daily','hourly','every hour') or lower(cr.frequency) ~ '^[1-9][0-9]*x daily$' or lower(cr.frequency) ~ '^every [1-9][0-9]* (hours?|min)$')
 and not exists(select 1 from public.travel_disruption_events e where e.route_id=cr.id and e.is_active and (e.ends_at is null or e.ends_at>depart))
 order by cr.duration_hours+case when lower(cr.frequency)='daily' then 24 when lower(cr.frequency) in ('hourly','every hour') then 1 when lower(cr.frequency) ~ 'x daily$' then 24.0/split_part(lower(cr.frequency),'x',1)::numeric when lower(cr.frequency) ~ ' min$' then split_part(lower(cr.frequency),' ',2)::numeric/60 else split_part(lower(cr.frequency),' ',2)::numeric end,cr.base_cost,cr.id limit 1;
 if not found then raise exception using errcode='P7501',message='No usable travel route'; end if;
 wait_hours:=case when lower(route.frequency)='daily' then 24 when lower(route.frequency) in ('hourly','every hour') then 1 when lower(route.frequency) ~ 'x daily$' then 24.0/split_part(lower(route.frequency),'x',1)::numeric when lower(route.frequency) ~ ' min$' then split_part(lower(route.frequency),' ',2)::numeric/60 else split_part(lower(route.frequency),' ',2)::numeric end;
 depart:=depart+wait_hours*interval '1 hour';
 arrive:=depart+route.duration_hours*interval '1 hour';
 if arrive+interval '2 hours'>d.scheduled_at then raise exception using errcode='P7501',message='Insufficient travel time'; end if;
 insert into public.npc_industry_tour_travel(tour_plan_id,destination_position,route_id,from_city_id,to_city_id,transport_type,duration_hours,base_cost,departure_at,arrival_at)
 values(p.id,d.position,route.id,previous_city,d.city_id,route.transport_type,route.duration_hours,route.base_cost,depart,arrive);
 elsif depart+interval '2 hours'>d.scheduled_at then raise exception using errcode='P7501',message='Insufficient rest'; end if;
 end if;
 if not public.confirm_npc_industry_gig(d.gig_plan_id) then raise exception using errcode='P7501',message='Gig confirmation rejected'; end if;
 previous_city:=d.city_id;previous_start:=d.scheduled_at;streak:=streak+1;
 end loop;
 update public.npc_industry_plans set status='committed' where id=p.id;
 update public.npc_industry_artists set last_tour_at=t.starts_at where id=a.id;
 exception when sqlstate 'P7501' then return false;
 end;
 return true;
end;
$$;
revoke all on function public.confirm_npc_industry_tour(uuid) from public,anon,authenticated;
grant execute on function public.confirm_npc_industry_tour(uuid) to service_role;
comment on function public.confirm_npc_industry_tour(uuid) is 'Atomic internal commitment of all proposed gigs and intercity travel legs. Uses direct routes, conservative frequency waits and current disruption checks. Does not reserve player venues or transport; origin-to-first and final-return travel, fatigue and global budgets are not enforced.';
