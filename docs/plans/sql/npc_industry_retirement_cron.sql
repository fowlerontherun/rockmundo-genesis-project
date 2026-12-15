-- Run the existing guarded retirement processor before the hourly career transition job.
do $$
begin
 if current_user <> 'postgres' then raise exception 'Trusted scheduler owner required'; end if;
 if not exists(select 1 from cron.job where jobname='npc-industry-retirement') then
 perform cron.schedule('npc-industry-retirement','32 * * * *','select public.process_npc_industry_retirements();');
 end if;
end;
$$;
