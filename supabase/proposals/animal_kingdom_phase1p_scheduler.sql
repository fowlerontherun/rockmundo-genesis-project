-- Phase 1P candidate: durable cursor for bounded pg_cron boarding sweeps.
-- Apply only after the offline boarding candidate. No schedule is installed.
-- Disabled by default, with DBA-only activation after the release gates.
create table animal_kingdom.boarding_scheduler_control (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  next_after uuid,
  last_tick_at timestamptz,
  last_processed integer not null default 0 check(last_processed>=0),
  last_admitted integer not null default 0 check(last_admitted>=0)
);
insert into animal_kingdom.boarding_scheduler_control(singleton) values(true);
alter table animal_kingdom.boarding_scheduler_control enable row level security;
revoke all on animal_kingdom.boarding_scheduler_control from public,anon,authenticated,service_role;

-- Trusted backend only. The transaction-scoped lock prevents overlapping
-- ticks. Cursor and placements commit together; exceptions roll back both.
create function animal_kingdom.run_boarding_tick()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_control animal_kingdom.boarding_scheduler_control;
  v_batch record;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('rockmundo:animal-kingdom:boarding-tick:v1',0)) then
    return jsonb_build_object('skipped',true,'reason','already_running');
  end if;
  select * into strict v_control from animal_kingdom.boarding_scheduler_control where singleton for update;
  if not v_control.enabled then
    return jsonb_build_object('skipped',true,'reason','disabled');
  end if;
  select * into strict v_batch from animal_kingdom.admit_offline_boarding_batch(v_control.next_after,100);
  update animal_kingdom.boarding_scheduler_control
    set next_after=v_batch.next_after,last_tick_at=clock_timestamp(),
        last_processed=v_batch.processed,last_admitted=v_batch.admitted
    where singleton;
  return jsonb_build_object('skipped',false,'processed',v_batch.processed,
    'admitted',v_batch.admitted,'sweep_complete',v_batch.next_after is null);
end $$;
revoke all on function animal_kingdom.run_boarding_tick() from public,anon,authenticated,service_role;
grant execute on function animal_kingdom.run_boarding_tick() to service_role;
