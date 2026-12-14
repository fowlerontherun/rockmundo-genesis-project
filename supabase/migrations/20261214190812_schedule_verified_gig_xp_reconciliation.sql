create or replace function public.reconcile_verified_gig_xp_batch() returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_id uuid; v_result jsonb; v_recovered int:=0; v_xp int:=0; v_skipped int:=0; v_failed int:=0; v_summary jsonb;
begin
for v_id in select g.id from public.gigs g join public.gig_financial_settlements f on f.gig_id=g.id join public.gig_lineup_state l on l.gig_id=g.id and l.status='finalised' where g.status='completed' and g.result_ready_at is not null and g.completed_at<now()-interval '15 minutes' and not exists(select 1 from public.experience_ledger e where e.activity_type='gig_performance' and e.metadata->>'gig_id'=g.id::text) and exists(select 1 from public.gig_performers gp where gp.gig_id=g.id) and not exists(select 1 from public.gig_performers gp where gp.gig_id=g.id and (gp.lineup_status is distinct from 'performed' or gp.performed_at is null or not exists(select 1 from public.band_members bm join public.profiles pr on pr.id=bm.profile_id where bm.band_id=g.band_id and bm.profile_id=gp.profile_id and bm.joined_at<=g.started_at and not coalesce(bm.is_touring_member,false) and pr.user_id is not null))) order by g.completed_at,g.id limit 20 loop
begin
v_result=public.recover_verified_gig_xp(v_id);
if v_result->>'status'='recovered' then v_recovered=v_recovered+1; v_xp=v_xp+coalesce((v_result->>'xp')::int,0); else v_skipped=v_skipped+1; end if;
exception when others then v_failed=v_failed+1; raise warning 'Gig XP reconciliation failed for %: %',v_id,sqlstate;
end;
end loop;
v_summary=jsonb_build_object('recovered',v_recovered,'xp',v_xp,'skipped',v_skipped,'failed',v_failed);
insert into public.cron_job_runs(job_name,started_at,completed_at,status,triggered_by,result_summary,processed_count,error_count) values('reconcile-verified-gig-xp',now(),now(),case when v_failed>0 then 'error' else 'success' end,'pg_cron',v_summary,v_recovered,v_failed);
return v_summary;
end $$;
revoke all on function public.reconcile_verified_gig_xp_batch() from public,anon,authenticated;
grant execute on function public.reconcile_verified_gig_xp_batch() to service_role;
select cron.schedule('reconcile-verified-gig-xp','7,22,37,52 * * * *','select public.reconcile_verified_gig_xp_batch();');
