-- Rollback-only integration fixture. Run as postgres in a quiet test environment.
do $$
declare a uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); v uuid; cap integer; t timestamptz:=statement_timestamp()+interval '12 hours'; result jsonb;
begin
 if exists(select 1 from public.npc_industry_artists where enabled) or exists(select 1 from public.npc_industry_plans) then raise exception 'Fixture requires empty inactive simulation'; end if;
 if not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Fixture requires paused config'; end if;
 select id,capacity into v,cap from public.venues where capacity>=100 and capacity<100000 order by id limit 1;
 if not found then raise exception 'No suitable fixture venue'; end if;
 begin
 insert into public.npc_industry_artists(id,artist_key,display_name,genre,identity_type,rights_status,enabled) values(a,'fixture:'||a,'Rollback Test Artist','Rock','fictional','approved',true);
 insert into public.npc_industry_plans(id,artist_id,idempotency_key,kind,scheduled_at,status) values(p,a,'fixture:'||p,'gig',t,'committed');
 insert into public.npc_industry_gig_proposals(plan_id,venue_id,starts_at,capacity,expected_attendance) values(p,v,t,cap+1,50);
 insert into public.npc_industry_gig_tickets(plan_id,on_sale_at,capacity,expected_attendance,price,reference_price,tickets_sold) values(p,t-interval '3 days',cap+1,50,20,20,40);
 if public.cancel_conflicted_npc_industry_gig(p) then raise exception 'Paused cancellation incorrectly allowed'; end if;
 update public.npc_industry_config set enabled=true,dry_run=false where singleton;
 perform public.detect_npc_industry_venue_conflicts();
 if not exists(select 1 from public.npc_industry_venue_conflicts where plan_id=p and reason='capacity_changed' and resolved_at is null) then raise exception 'Conflict detection failed'; end if;
 result:=public.process_npc_industry_conflict_recovery();
 if (result->>'cancelled')::integer is distinct from 1 then raise exception 'Recovery failed: %',result; end if;
 if not public.cancel_conflicted_npc_industry_gig(p) then raise exception 'Retry failed'; end if;
 if not exists(select 1 from public.npc_industry_gig_cancellations where plan_id=p and tickets_refunded=40 and refund_value=800) then raise exception 'Refund mismatch'; end if;
 if not exists(select 1 from public.npc_industry_plans where id=p and status='cancelled') then raise exception 'Cancellation status mismatch'; end if;
 if not exists(select 1 from public.npc_industry_gig_tickets where plan_id=p and tickets_sold=40) then raise exception 'Ticket history lost'; end if;
 if not exists(select 1 from public.npc_industry_venue_conflicts where plan_id=p and resolved_at is not null) then raise exception 'Conflict not cleared'; end if;
 raise exception using errcode='ZX001',message='intentional fixture rollback';
 exception when sqlstate 'ZX001' then raise notice 'PASS: cancellation, refund, retry, history, paused guard, conflict recovery; fixture rolled back';
 end;
 if exists(select 1 from public.npc_industry_artists where id=a) or not exists(select 1 from public.npc_industry_config where singleton and not enabled and dry_run) then raise exception 'Rollback failed'; end if;
end;
$$;