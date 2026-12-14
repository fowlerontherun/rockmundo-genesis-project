-- Hourly aggregate diagnostics only. No live industry work.
-- Use the existing trusted postgres scheduler owner, not a broad auth.users grant.
do $$
begin
 if current_user <> 'postgres' or not has_table_privilege(current_user,'auth.users','SELECT') then
 raise exception 'NPC activity collector requires trusted database scheduler owner';
 end if;
 if not exists(select 1 from cron.job where jobname='npc-industry-activity-collector') then
 perform cron.schedule('npc-industry-activity-collector','7 * * * *','select public.collect_npc_industry_activity_snapshot();');
 end if;
end;
$$;
