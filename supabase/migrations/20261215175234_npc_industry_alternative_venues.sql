-- Read-only recovery candidates. Keep city, time and ticket capacity unchanged.
create function public.find_npc_industry_alternative_venues(p_plan uuid)
returns table(venue_id uuid,capacity integer,expected_attendance integer)
language sql stable security invoker set search_path='' as $$
 select v.id,v.capacity,q.expected_attendance
 from public.npc_industry_plans p
 join public.npc_industry_gig_proposals q on q.plan_id=p.id
 join public.npc_industry_venue_conflicts x on x.plan_id=p.id and x.resolved_at is null
 join public.npc_industry_artists a on a.id=p.artist_id
 join public.venues old on old.id=q.venue_id
 join public.venues v on v.city_id=old.city_id and v.id<>old.id
 join public.cities c on c.id=v.city_id
 join public.npc_industry_chart_countries cm on cm.country=c.country
 join public.npc_industry_markets m on m.artist_id=a.id and m.country_code=cm.country_code
 cross join lateral (select floor(m.fans::numeric*m.popularity*(0.02+0.08*a.fame/10000)) demand) d
 where p.id=p_plan and p.kind='gig' and p.status in ('proposed','committed')
 and p.scheduled_at=q.starts_at and p.scheduled_at>=statement_timestamp()+interval '48 hours'
 and a.enabled and a.rights_status='approved' and a.retired_at is null
 and (a.identity_type='fictional' or a.activity_classification='active')
 and p.scheduled_at>=a.career_started_at and p.scheduled_at<a.career_started_at+a.max_career_days*interval '24 hours'
 and v.capacity=q.capacity and coalesce(v.slots_per_day,0)>=1
 and d.demand>=20 and v.capacity between d.demand*0.5 and d.demand*1.5
 and q.expected_attendance<=least(d.demand,v.capacity)
 and not exists(select 1 from public.gigs g where g.venue_id=v.id and (g.scheduled_date at time zone 'UTC')::date=(q.starts_at at time zone 'UTC')::date and g.status is distinct from 'cancelled')
 and not exists(select 1 from public.npc_industry_gig_proposals other where other.venue_id=v.id and other.starts_at=q.starts_at)
 and (select count(*) from public.npc_industry_gig_proposals other join public.npc_industry_plans op on op.id=other.plan_id where other.venue_id=v.id and op.status in ('proposed','committed','completed') and other.starts_at>=date_trunc('week',q.starts_at at time zone 'UTC') at time zone 'UTC' and other.starts_at<(date_trunc('week',q.starts_at at time zone 'UTC') at time zone 'UTC')+interval '168 hours')<floor(v.slots_per_day::numeric*7*0.2)
 order by v.id limit 20;
$$;
revoke all on function public.find_npc_industry_alternative_venues(uuid) from public,anon,authenticated;
grant execute on function public.find_npc_industry_alternative_venues(uuid) to service_role;
comment on function public.find_npc_industry_alternative_venues(uuid) is 'Read-only recovery candidates in same city and capacity, preserving ticket ledger and intercity tour routes. Revalidate transactionally before relocation. Does not reserve venue.';
