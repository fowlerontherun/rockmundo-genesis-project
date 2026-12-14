-- OPERATIONAL PROPOSAL ONLY: do not run until schema promotion, full
-- verification, and explicit production authorization. Creates a disabled
-- sweep schedule; does not enable boarding, natural lifespan transitions or adoption.
-- Phase 1X reuses this same job and cursor, with independent lifetime_control.
-- Keep lifetime_control.enabled=false until the lifecycle release gate passes.
-- No additional lifespan cron job is needed.
-- Stop: UPDATE animal_kingdom.boarding_scheduler_control SET enabled=false WHERE singleton;
-- Then SELECT cron.unschedule('rockmundo-pet-emergency-boarding-v1');
-- DBA may enable the control only after staging/canary verification.
do $$
begin
  if not exists(select 1 from pg_extension where extname='pg_cron') then
    raise exception 'pg_cron_required';
  end if;
  if to_regprocedure('animal_kingdom.run_boarding_tick()') is null then
    raise exception 'boarding_candidate_not_promoted';
  end if;
  if not exists(select 1 from animal_kingdom.boarding_scheduler_control where singleton and not enabled) then
    raise exception 'boarding_control_must_be_disabled';
  end if;
  if exists(select 1 from cron.job where jobname='rockmundo-pet-emergency-boarding-v1') then
    raise exception 'boarding_job_exists_inspect_before_replacing';
  end if;
  perform cron.schedule('rockmundo-pet-emergency-boarding-v1','*/5 * * * *',
    'select animal_kingdom.run_boarding_tick();');
end $$;
-- Observe job status in cron.job_run_details; do not store HTTP credentials.
