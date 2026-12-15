-- Rollback-only relocation fixture; requires inactive empty simulation.
do $$
declare a uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); old_v uuid; new_v uuid; cap integer; cc text; t timestamptz:=statement_timestamp()+interval '5 days';
begin
 if exists(select 1 from public.npc_industry_artists where enabled) or exists(select 1 from public.npc_industry_plans) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Fixture requires inactive empty simulation'; end if;
 select v.id,w.id,w.capacity,cm.country_code into old_v,new_v,cap,cc
 from public.venues v join public.venues w on w.city_id=v.city_id and w.id<>v.id
 join public.cities c on c.id=v.city_id join public.npc_industry_chart_countries cm on cm.country=c.country
 where w.capacity between 100 and 10000 and w.slots_per_day>=1 and v.capacity<>w.capacity
 and not exists(select 1 from public.gigs g where g.venue_id=w.id and (g.scheduled_date at time zone 'UTC')::date=(t at time zone 'UTC')::date and g.status is distinct from 'cancelled')
 order by v.id,w.id limit 1;
 if not found then raise exception 'No suitable venue pair'; end if;
 begin
 insert into public.npc_industry_artists(id,artist_key,display_name,genre,identity_type,rights_status,enabled,fame) values(a,'fixture:'||a,'Rollback Relocation Artist','Rock','fictional','approved',true,10000);
 insert into public.npc_industry_markets(artist_id,country_code,fans,popularity) values(a,cc,cap*10,1);
 insert into public.npc_industry_plans(id,artist_id,idempotency_key,kind,scheduled_at,status) values(p,a,'fixture:'||p,'gig',t,'committed');
 insert into public.npc_industry_gig_proposals(plan_id,venue_id,starts_at,capacity,expected_attendance) values(p,old_v,t,cap,cap);
 insert into public.npc_industry_gig_tickets(plan_id,on_sale_at,capacity,expected_attendance,price,reference_price,tickets_sold) values(p,t-interval '10 days',cap,cap,20,20,40);
 perform public.detect_npc_industry_venue_conflicts();
 if public.relocate_npc_industry_gig(p,new_v) then raise exception 'Paused relocation allowed'; end if;
 update public.npc_industry_config set enabled=true,dry_run=false where singleton;
 if not exists(select 1 from public.find_npc_industry_alternative_venues(p) where venue_id=new_v) then raise exception 'Candidate missing'; end if;
 if not public.relocate_npc_industry_gig(p,new_v) then raise exception 'Relocation failed'; end if;
 if not public.relocate_npc_industry_gig(p,new_v) or public.relocate_npc_industry_gig(p,old_v) then raise exception 'Retry/limit failed'; end if;
 if not exists(select 1 from public.npc_industry_gig_proposals where plan_id=p and venue_id=new_v and starts_at=t and capacity=cap) then raise exception 'Proposal mismatch'; end if;
 if not exists(select 1 from public.npc_industry_plans where id=p and scheduled_at=t and status='committed') then raise exception 'Plan changed'; end if;
 if not exists(select 1 from public.npc_industry_gig_tickets where plan_id=p and tickets_sold=40 and price=20 and capacity=cap) then raise exception 'Tickets changed'; end if;
 if not exists(select 1 from public.npc_industry_venue_relocations where plan_id=p and old_venue_id=old_v and new_venue_id=new_v) then raise exception 'Audit missing'; end if;
 if not exists(select 1 from public.npc_industry_venue_conflicts where plan_id=p and resolved_at is not null) then raise exception 'Conflict not resolved'; end if;
 raise exception using errcode='ZX001',message='rollback fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 if exists(select 1 from public.npc_industry_artists where id=a) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Rollback failed'; end if;
end;
$$;