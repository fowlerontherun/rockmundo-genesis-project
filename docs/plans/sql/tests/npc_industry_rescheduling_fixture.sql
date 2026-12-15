-- Rollback-only fixture; existing player booking is read only.
do $$
declare a uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); v uuid; cap integer; cc text; t timestamptz; n timestamptz; g_id uuid; original jsonb;
begin
 if exists(select 1 from public.npc_industry_artists where enabled) or exists(select 1 from public.npc_industry_plans) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Fixture requires inactive empty simulation'; end if;
 select g.id,w.id,w.capacity,cm.country_code,g.scheduled_date,g.scheduled_date+interval '24 hours',to_jsonb(g)
 into g_id,v,cap,cc,t,n,original
 from public.gigs g join public.venues w on w.id=g.venue_id join public.cities c on c.id=w.city_id join public.npc_industry_chart_countries cm on cm.country=c.country
 where g.scheduled_date>statement_timestamp()+interval '48 hours' and g.status is distinct from 'cancelled' and w.capacity>=20 and w.capacity<=100000 and w.slots_per_day>=1
 and date_trunc('week',g.scheduled_date at time zone 'UTC')=date_trunc('week',(g.scheduled_date+interval '24 hours') at time zone 'UTC')
 and not exists(select 1 from public.gigs h where h.venue_id=w.id and (h.scheduled_date at time zone 'UTC')::date=((g.scheduled_date+interval '24 hours') at time zone 'UTC')::date and h.status is distinct from 'cancelled')
 and not exists(select 1 from public.venues z where z.city_id=w.city_id and z.id<>w.id and z.capacity=w.capacity and z.slots_per_day>=1)
 order by g.scheduled_date,g.id limit 1;
 if not found then raise exception 'No eligible conflict fixture'; end if;
 begin
 insert into public.npc_industry_artists(id,artist_key,display_name,genre,identity_type,rights_status,enabled,fame) values(a,'fixture:'||a,'Rollback Reschedule Artist','Rock','fictional','approved',true,10000);
 insert into public.npc_industry_markets(artist_id,country_code,fans,popularity) values(a,cc,cap*10,1);
 insert into public.npc_industry_plans(id,artist_id,idempotency_key,kind,scheduled_at,status) values(p,a,'fixture:'||p,'gig',t,'committed');
 insert into public.npc_industry_gig_proposals(plan_id,venue_id,starts_at,capacity,expected_attendance) values(p,v,t,cap,cap);
 perform public.detect_npc_industry_venue_conflicts();
 if public.reschedule_npc_industry_gig(p,n) then raise exception 'Paused reschedule allowed'; end if;
 update public.npc_industry_config set enabled=true,dry_run=false where singleton;
 if public.reschedule_npc_industry_gig(p,t-interval '24 hours') or public.reschedule_npc_industry_gig(p,t+interval '7 days') then raise exception 'Invalid date allowed'; end if;
 if exists(select 1 from public.find_npc_industry_alternative_venues(p)) then raise exception 'Unexpected relocation candidate'; end if;
 if not public.reschedule_npc_industry_gig(p,n) then raise exception 'Rescheduling failed'; end if;
 if not public.reschedule_npc_industry_gig(p,n) or public.reschedule_npc_industry_gig(p,n+interval '24 hours') then raise exception 'Retry or limit failed'; end if;
 if not exists(select 1 from public.npc_industry_plans where id=p and scheduled_at=n and status='committed') then raise exception 'Plan mismatch'; end if;
 if not exists(select 1 from public.npc_industry_gig_proposals where plan_id=p and venue_id=v and starts_at=n and capacity=cap) then raise exception 'Proposal mismatch'; end if;
 if not exists(select 1 from public.npc_industry_gig_reschedules where plan_id=p and old_starts_at=t and new_starts_at=n) then raise exception 'Audit missing'; end if;
 if not exists(select 1 from public.npc_industry_venue_conflicts where plan_id=p and resolved_at is not null) then raise exception 'Conflict not cleared'; end if;
 if (select to_jsonb(g) from public.gigs g where id=g_id) is distinct from original then raise exception 'Player booking changed'; end if;
 raise exception using errcode='ZX001',message='rollback fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 if exists(select 1 from public.npc_industry_artists where id=a) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Rollback failed'; end if;
end;
$$;