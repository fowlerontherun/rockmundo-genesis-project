create function public.find_npc_industry_support_candidates(p_plan uuid)
returns table(band_id uuid,band_name text,band_fame integer)
language sql stable security invoker set search_path='' as $$
 select b.id,b.name::text,coalesce(b.fame,0)
 from public.npc_industry_plans p
 join public.npc_industry_artists a on a.id=p.artist_id
 join public.npc_industry_gig_proposals q on q.plan_id=p.id
 join public.venues v on v.id=q.venue_id
 join public.band_support_preferences pref on pref.enabled and pref.single_gigs_enabled
 join public.bands b on b.id=pref.band_id
 where p.id=p_plan and p.kind='gig' and p.status='committed'
 and p.scheduled_at>=statement_timestamp()+interval '48 hours'
 and a.enabled and a.rights_status='approved' and a.retired_at is null
 and b.status::text='active' and b.leader_id is not null
 and coalesce(pref.minimum_headliner_fame,0)<=a.fame
 and coalesce(pref.minimum_venue_capacity,0)<=q.capacity
 and (coalesce(cardinality(pref.preferred_genres),0)=0 or exists(select 1 from unnest(pref.preferred_genres) x where lower(trim(x))=lower(trim(a.genre))))
 and exists(select 1 from public.band_support_availability av where av.band_id=b.id and av.city_id=v.city_id and av.status='active' and av.available_from<=(p.scheduled_at at time zone 'UTC')::date and av.available_until>=((p.scheduled_at+interval '2 hours') at time zone 'UTC')::date)
 and not exists(select 1 from public.gigs g where g.status is distinct from 'cancelled' and (g.band_id=b.id or exists(select 1 from public.gig_support_slots ss where ss.gig_id=g.id and ss.support_band_id=b.id and ss.status='accepted')) and g.scheduled_date<p.scheduled_at+interval '24 hours' and coalesce(g.scheduled_end,g.scheduled_date+interval '2 hours')>p.scheduled_at-interval '24 hours')
 and exists(select 1 from public.npc_industry_config c where c.singleton and c.enabled and not c.dry_run)
 order by coalesce(b.fame,0),b.id limit 20;
$$;
revoke all on function public.find_npc_industry_support_candidates(uuid) from public,anon,authenticated;
grant execute on function public.find_npc_industry_support_candidates(uuid) to service_role;
comment on function public.find_npc_industry_support_candidates(uuid) is 'Internal local single-show shortlist only, no invitation or booking. UTC date availability and conservative 24-hour gig conflict buffer; final consent, membership, travel and calendar validation required.';
