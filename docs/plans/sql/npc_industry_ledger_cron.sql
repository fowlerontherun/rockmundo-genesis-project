-- Run protected activity imports together, independently of the provisional collector.
create function public.refresh_npc_industry_activity_ledger()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare g integer; r integer; e integer;
begin
 g:=public.ingest_npc_industry_gig_activity();
 r:=public.ingest_npc_industry_recording_activity();
 e:=public.ingest_npc_industry_education_activity();
 return jsonb_build_object('gig_events',g,'recording_events',r,'education_events',e);
end;
$$;
revoke all on function public.refresh_npc_industry_activity_ledger() from public,anon,authenticated,service_role;
do $$
begin
 if current_user<>'postgres' then raise exception 'Trusted scheduler owner required'; end if;
 if not exists(select 1 from cron.job where jobname='npc-industry-protected-activity-ingest') then
 perform cron.schedule('npc-industry-protected-activity-ingest','17 * * * *','select public.refresh_npc_industry_activity_ledger();');
 end if;
end;
$$;
