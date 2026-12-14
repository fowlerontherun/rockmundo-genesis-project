create or replace function public.monitor_gig_completion_health() returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare v_cleared int; v_overdue int; v_flagged int; v_oldest timestamptz; v_summary jsonb;
begin
update public.gigs g set completion_needs_attention=false,completion_last_error=null,completion_next_retry_at=null,completion_claimed_at=null,updated_at=now()
where g.status='completed' and g.result_ready_at is not null and g.completed_at is not null
and (g.completion_needs_attention or g.completion_last_error is not null or g.completion_next_retry_at is not null or g.completion_claimed_at is not null)
and exists(select 1 from public.gig_outcomes o where o.gig_id=g.id and o.completed_at is not null and (o.production_breakdown->>'finance_version' is distinct from 'arena_stadium_v2' or exists(select 1 from public.gig_financial_settlements f where f.gig_id=g.id)));
get diagnostics v_cleared=row_count;
select count(*),count(*) filter(where completion_needs_attention),min(coalesce(scheduled_end,started_at+interval '1 hour',scheduled_date+interval '1 hour')) into v_overdue,v_flagged,v_oldest
from public.gigs where status='in_progress' and coalesce(scheduled_end,started_at+interval '1 hour',scheduled_date+interval '1 hour')<now()-interval '30 minutes';
v_summary=jsonb_build_object('overdue',v_overdue,'flagged',v_flagged,'oldest_due',v_oldest,'cleared',v_cleared);
insert into public.cron_job_runs(job_name,started_at,completed_at,status,triggered_by,result_summary,processed_count,error_count,error_message) values('monitor-gig-completion-health',now(),now(),case when v_overdue>0 then 'error' else 'success' end,'pg_cron',v_summary,v_cleared,v_overdue,case when v_overdue>0 then 'Overdue gigs require recovery' end);
return v_summary;
end $$;
revoke all on function public.monitor_gig_completion_health() from public,anon,authenticated;
grant execute on function public.monitor_gig_completion_health() to service_role;
select cron.schedule('monitor-gig-completion-health','*/15 * * * *','select public.monitor_gig_completion_health();');
