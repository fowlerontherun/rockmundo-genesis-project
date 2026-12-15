-- Retain account-linked diagnostic events for 90 days, aggregate diagnostics for 365.
-- Never delete gameplay records, canonical planning snapshots or exclusions.
create function public.prune_npc_industry_telemetry()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare events integer; snapshots integer;
begin
 delete from public.npc_industry_player_activity
 where recorded_at<statement_timestamp()-interval '90 days';
 get diagnostics events=row_count;
 delete from public.npc_industry_engagement_snapshots
 where captured_at<statement_timestamp()-interval '365 days';
 get diagnostics snapshots=row_count;
 return jsonb_build_object('events_deleted',events,'snapshots_deleted',snapshots);
end;
$$;
revoke all on function public.prune_npc_industry_telemetry() from public,anon,authenticated,service_role;
comment on function public.prune_npc_industry_telemetry() is 'Daily retention for derived activity diagnostics only; 90-day event history exceeds 30-day reporting and import window. Aggregate diagnostics retained 365 days.';
do $$
begin
 if current_user<>'postgres' then raise exception 'Trusted scheduler owner required'; end if;
 if not exists(select 1 from cron.job where jobname='npc-industry-telemetry-retention') then
 perform cron.schedule('npc-industry-telemetry-retention','43 4 * * *','select public.prune_npc_industry_telemetry();');
 end if;
end;
$$;
