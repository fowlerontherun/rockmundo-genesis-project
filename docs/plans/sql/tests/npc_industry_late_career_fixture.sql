-- Rollback-only late-career settlement and retirement fixture.
do $$
declare a uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); v uuid; cap integer; cc text; t timestamptz:=statement_timestamp()-interval '4 hours'; result jsonb; growth public.npc_industry_gig_growth_awards%rowtype; perf public.npc_industry_gig_results%rowtype; fin public.npc_industry_gig_finance%rowtype; artist_after jsonb; market_after jsonb;
begin
 if exists(select 1 from public.npc_industry_artists where enabled) or exists(select 1 from public.npc_industry_plans) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Fixture requires inactive empty simulation'; end if;
 select w.id,w.capacity,cm.country_code into v,cap,cc from public.venues w join public.cities c on c.id=w.city_id join public.npc_industry_chart_countries cm on cm.country=c.country
 where w.capacity between 100 and 1000 and not exists(select 1 from public.gigs g where g.venue_id=w.id and (g.scheduled_date at time zone 'UTC')::date=(t at time zone 'UTC')::date and g.status is distinct from 'cancelled') order by w.id limit 1;
 if not found then raise exception 'No fixture venue'; end if;
 begin
 insert into public.npc_industry_artists(id,artist_key,display_name,genre,identity_type,rights_status,enabled,fame,current_skill,max_skill,career_started_at) values(a,'fixture:'||a,'Rollback Settlement Artist','Rock','fictional','approved',true,9999,84,85,t-interval '10950 days'+interval '1 hour');
 insert into public.npc_industry_markets(artist_id,country_code,fans,popularity) values(a,cc,10000,1);
 insert into public.npc_industry_plans(id,artist_id,idempotency_key,kind,scheduled_at,status) values(p,a,'fixture:'||p,'gig',t,'committed');
 insert into public.npc_industry_gig_proposals(plan_id,venue_id,starts_at,capacity,expected_attendance) values(p,v,t,cap,cap);
 insert into public.npc_industry_gig_tickets(plan_id,on_sale_at,capacity,expected_attendance,price,reference_price,tickets_sold) values(p,t-interval '10 days',cap,cap,20,20,cap);
 result:=public.process_npc_industry_due_gigs();
 if result->>'status' is distinct from 'paused' then raise exception 'Pause guard failed'; end if;
 update public.npc_industry_config set enabled=true,dry_run=false where singleton;
 if public.process_npc_industry_retirements()<>0 then raise exception 'Retired with outstanding commitment'; end if;
 if not public.complete_npc_industry_gig(p) then raise exception 'Late performance completion failed'; end if;
 if public.process_npc_industry_retirements()<>0 then raise exception 'Retired before growth and finance'; end if;
 result:=public.process_npc_industry_due_gigs();
 if (result->>'settled')::integer is distinct from 1 then raise exception 'Settlement failed: %',result; end if;
 select * into strict perf from public.npc_industry_gig_results where plan_id=p;
 select * into strict growth from public.npc_industry_gig_growth_awards where plan_id=p;
 select * into strict fin from public.npc_industry_gig_finance where plan_id=p;
 if perf.tickets_sold<>cap or perf.attendance<floor(cap*0.88) or perf.attendance>cap or perf.quality not between 0 and 100 or perf.engagement not between 0 and 100 then raise exception 'Performance mismatch'; end if;
 if growth.fans_awarded<>perf.fan_gain or growth.fame_awarded<>least(1,perf.fame_gain) or growth.skill_awarded<>1 then raise exception 'Growth mismatch'; end if;
 if not exists(select 1 from public.npc_industry_artists where id=a and current_skill=85 and fame=9999+growth.fame_awarded) or not exists(select 1 from public.npc_industry_markets where artist_id=a and country_code=cc and fans=10000+growth.fans_awarded) then raise exception 'Artist/market balances mismatch'; end if;
 if fin.gross<>cap*20 or fin.total_cost<>fin.venue_cost+fin.production_cost+fin.staffing_cost+fin.promotion_cost+fin.ticketing_cost or fin.operating_profit<>fin.gross-fin.total_cost then raise exception 'Finance mismatch'; end if;
 if not exists(select 1 from public.npc_industry_plans where id=p and status='completed') then raise exception 'Plan not completed'; end if;
 select to_jsonb(x) into artist_after from public.npc_industry_artists x where id=a;
 select to_jsonb(x) into market_after from public.npc_industry_markets x where artist_id=a and country_code=cc;
 result:=public.process_npc_industry_due_gigs();
 if (result->>'settled')::integer is distinct from 0 or not public.complete_npc_industry_gig(p) or not public.apply_npc_industry_gig_growth(p) or not public.settle_npc_industry_gig_finance(p) then raise exception 'Retry failed'; end if;
 if (select to_jsonb(x) from public.npc_industry_artists x where id=a) is distinct from artist_after or (select to_jsonb(x) from public.npc_industry_markets x where artist_id=a and country_code=cc) is distinct from market_after then raise exception 'Duplicate reward'; end if;
 if public.process_npc_industry_retirements()<>1 then raise exception 'Retirement after settlement failed'; end if;
 if not exists(select 1 from public.npc_industry_artists where id=a and not enabled and retired_at is not null and career_state='resting') then raise exception 'Retired state mismatch'; end if;
 if public.process_npc_industry_retirements()<>0 then raise exception 'Repeated retirement'; end if;
 raise exception using errcode='ZX001',message='rollback fixture';
 exception when sqlstate 'ZX001' then null;
 end;
 if exists(select 1 from public.npc_industry_artists where id=a) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Rollback failed'; end if;
end;
$$;