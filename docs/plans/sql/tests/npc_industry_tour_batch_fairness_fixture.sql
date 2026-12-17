-- Rollback-only tour settlement integration fixture, not a booking/route creation test.
do $$
declare a uuid:=gen_random_uuid(); tour uuid:=gen_random_uuid(); g1 uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); v1 uuid; v2 uuid; cap1 integer; cap2 integer; cc1 text; cc2 text; route public.city_transport_routes%rowtype; t2 timestamptz:=statement_timestamp()-interval '4 hours'; t1 timestamptz:=t2-interval '4 days'; summary public.npc_industry_partial_tour_results%rowtype; totals record; snapshot jsonb; outcome jsonb; blocker uuid; blocker_ids uuid[]:='{}'; i integer;
begin
 if exists(select 1 from public.npc_industry_artists where enabled) or exists(select 1 from public.npc_industry_plans) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Fixture requires inactive empty simulation'; end if;
 select v.id,w.id,v.capacity,w.capacity,m.country_code,n.country_code,r.id
 into v1,v2,cap1,cap2,cc1,cc2,route.id
 from public.city_transport_routes r join public.venues v on v.city_id=r.from_city_id join public.venues w on w.city_id=r.to_city_id
 join public.cities c on c.id=v.city_id join public.cities d on d.id=w.city_id
 join public.npc_industry_chart_countries m on m.country=c.country join public.npc_industry_chart_countries n on n.country=d.country
 where v.capacity between 100 and 1000 and w.capacity between 100 and 1000 and r.duration_hours between 0 and 24 and r.base_cost>0
 and not exists(select 1 from public.gigs g where g.status is distinct from 'cancelled' and ((g.venue_id=v.id and (g.scheduled_date at time zone 'UTC')::date=(t1 at time zone 'UTC')::date) or (g.venue_id=w.id and (g.scheduled_date at time zone 'UTC')::date=(t2 at time zone 'UTC')::date)))
 order by r.id,v.id,w.id limit 1;
 if not found then raise exception 'No suitable fixture route'; end if;
 select * into strict route from public.city_transport_routes where id=route.id;
 begin
 insert into public.npc_industry_artists(id,artist_key,display_name,genre,identity_type,rights_status,enabled,fame,current_skill,max_skill,career_started_at) values(a,'fixture:'||a,'Rollback Tour Artist','Rock','fictional','approved',true,5000,70,85,t1-interval '5 years');
 insert into public.npc_industry_markets(artist_id,country_code,fans,popularity) values(a,cc1,10000,1),(a,cc2,10000,1) on conflict do nothing;
 insert into public.npc_industry_plans(id,artist_id,idempotency_key,kind,scheduled_at,status) values(tour,a,'fixture:'||tour,'tour',t1,'committed'),(g1,a,'fixture:'||g1,'gig',t1,'committed'),(g2,a,'fixture:'||g2,'gig',t2,'committed');
 insert into public.npc_industry_gig_proposals(plan_id,venue_id,starts_at,capacity,expected_attendance) values(g1,v1,t1,cap1,cap1),(g2,v2,t2,cap2,cap2);
 insert into public.npc_industry_gig_tickets(plan_id,on_sale_at,capacity,expected_attendance,price,reference_price,tickets_sold) values(g1,t1-interval '10 days',cap1,cap1,20,20,cap1),(g2,t2-interval '10 days',cap2,cap2,20,20,cap2);
 insert into public.npc_industry_tours(plan_id,starts_at,ends_at,date_count,consecutive_gigs,rest_days) values(tour,t1,t2,2,2,1);
 insert into public.npc_industry_tour_dates(tour_plan_id,gig_plan_id,position) values(tour,g1,1),(tour,g2,2);
 insert into public.npc_industry_tour_travel(tour_plan_id,destination_position,route_id,from_city_id,to_city_id,transport_type,duration_hours,base_cost,departure_at,arrival_at)
 values(tour,2,route.id,route.from_city_id,route.to_city_id,route.transport_type,route.duration_hours,route.base_cost,t1+interval '1 day',t1+interval '1 day'+route.duration_hours*interval '1 hour');
 if public.complete_npc_industry_tour(tour) then raise exception 'Paused completion allowed'; end if;
 if public.process_npc_industry_due_tours()->>'status' is distinct from 'paused' then raise exception 'Runner pause guard failed'; end if;
 update public.npc_industry_config set enabled=true,dry_run=false where singleton;
 outcome:=public.process_npc_industry_due_tours();
 if (outcome->>'deferred')::integer is distinct from 1 or (outcome->>'errors')::integer is distinct from 0 then raise exception 'Runner failed to defer incomplete tour: %',outcome; end if;
 if public.complete_npc_industry_tour(tour) then raise exception 'Premature completion'; end if;
 select to_jsonb(x) into snapshot from public.npc_industry_artists x where id=a;
 update public.npc_industry_gig_proposals set capacity=capacity+1 where plan_id in(g1,g2);
 if not public.cancel_conflicted_npc_industry_gig(g1) then raise exception 'First cancellation failed'; end if;
 if public.settle_partial_npc_industry_tour(tour) then raise exception 'Premature settlement'; end if;
 if not public.cancel_conflicted_npc_industry_gig(g2) then raise exception 'Second cancellation failed'; end if;
 -- Twenty-one older incomplete tours would previously monopolise the batch.
 for i in 1..21 loop
 blocker:=gen_random_uuid(); blocker_ids:=array_append(blocker_ids,blocker);
 insert into public.npc_industry_plans(id,artist_id,idempotency_key,kind,scheduled_at,status) values(blocker,a,'fixture:'||blocker,'tour',t1-interval '10 days'-i*interval '1 day','committed');
 insert into public.npc_industry_tours(plan_id,starts_at,ends_at,date_count,consecutive_gigs,rest_days) values(blocker,t1-interval '10 days'-i*interval '1 day',t2-interval '10 days'-i*interval '1 day',2,2,1);
 end loop;
 outcome:=public.process_npc_industry_due_tours();
 if (outcome->>'deferred')::integer is distinct from 19 or (select count(*) from public.npc_industry_tours where plan_id=any(blocker_ids) and settlement_attempted_at is not null)<>19 then raise exception 'Batch limit or priority failed: %',outcome; end if;
 if (outcome->>'cancelled')::integer is distinct from 1 or (outcome->>'errors')::integer is distinct from 0 then raise exception 'Runner outcome mismatch: %',outcome; end if;
 outcome:=public.process_npc_industry_due_tours();
 if (outcome->>'deferred')::integer is distinct from 20 or (outcome->>'errors')::integer is distinct from 0 or (outcome->>'cancelled')::integer is distinct from 0 or (select count(*) from public.npc_industry_tours where plan_id=any(blocker_ids) and settlement_attempted_at is not null)<>21 then raise exception 'Retry rotation failed: %',outcome; end if;
 select * into strict summary from public.npc_industry_partial_tour_results where plan_id=tour;
 if summary.completed_performances<>0 or summary.cancelled_performances<>2 or summary.tickets_refunded<>cap1+cap2 or summary.refund_value<>(cap1+cap2)*20 or summary.gross<>0 or summary.gig_costs<>0 or summary.travel_costs<>route.base_cost or summary.operating_profit<>-route.base_cost or summary.fans_awarded<>0 or summary.fame_awarded<>0 or summary.skill_awarded<>0 or summary.attendance<>0 then raise exception 'Cancelled totals mismatch'; end if;
 if (select to_jsonb(x) from public.npc_industry_artists x where id=a) is distinct from snapshot then raise exception 'Artist changed'; end if;
 if not exists(select 1 from public.npc_industry_plans where id=tour and status='cancelled') or exists(select 1 from public.npc_industry_gig_results where plan_id in(g1,g2)) then raise exception 'Wrong terminal status'; end if;
 raise exception using errcode='ZX001',message='rollback fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 if exists(select 1 from public.npc_industry_artists where id=a) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Rollback failed'; end if;
end;
$$;