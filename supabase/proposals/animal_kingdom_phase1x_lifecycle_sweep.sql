-- Phase 1X candidate: one bounded maintenance sweep for boarding and natural
-- lifespan processing. No new cron job and no production activation.
-- The existing boarding switch remains the master scheduler stop; lifetime
-- control is an independent, disabled-by-default opt-in for natural passing.
alter table animal_kingdom.boarding_scheduler_control
  add column last_memorialized integer not null default 0 check(last_memorialized>=0);

-- Internal helper only. Shared by boarding-only RPC and the scheduled tick.
-- Keep lock order control -> calendar -> profile -> pet. Visit profiles in
-- UUID order and handle natural lifespan before boarding remaining companions.
create function animal_kingdom.process_pet_maintenance_batch(p_after uuid,p_limit integer,p_include_lifetimes boolean)
returns table(processed integer,admitted integer,memorialized integer,next_after uuid)
language plpgsql security definer set search_path=pg_catalog as $maintenance$
declare
  v_profile uuid;
  v_pet uuid;
  v_processed integer := 0;
  v_admitted integer := 0;
  v_memorialized integer := 0;
  v_inserted integer;
  v_last uuid;
  v_lifetimes boolean := false;
begin
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid_boarding_batch_limit' using errcode='22023';
  end if;
  if p_include_lifetimes is true then
    perform 1 from animal_kingdom.lifetime_control where singleton and enabled for share;
    v_lifetimes:=found;
    if v_lifetimes then
      lock table public.game_calendar_config in share mode;
    end if;
  end if;
  for v_profile in
    select p.id from public.profiles p
    where p.deleted_at is null and p.died_at is null
      and (p_after is null or p.id>p_after)
      and exists(select 1 from public.player_pets pp where pp.profile_id=p.id and pp.memorialized_at is null)
    order by p.id limit p_limit for update of p
  loop
    v_processed:=v_processed+1;
    v_last:=v_profile;
    if v_lifetimes then
      for v_pet in select pp.id from public.player_pets pp
        where pp.profile_id=v_profile and pp.breed_id='hamster:syrian' and pp.memorialized_at is null
        order by pp.id
      loop
        if animal_kingdom.memorialize_natural_lifespan(v_pet) then
          v_memorialized:=v_memorialized+1;
        end if;
      end loop;
    end if;
    if not animal_kingdom.has_approved_housing(v_profile) then
      insert into animal_kingdom.emergency_boarding(pet_id)
      select pp.id from public.player_pets pp where pp.profile_id=v_profile and pp.memorialized_at is null
      on conflict(pet_id) where returned_at is null do nothing;
      get diagnostics v_inserted=row_count;
      v_admitted:=v_admitted+v_inserted;
    end if;
  end loop;
  return query select v_processed,v_admitted,v_memorialized,case when v_processed=p_limit then v_last else null::uuid end;
end $maintenance$;
revoke all on function animal_kingdom.process_pet_maintenance_batch(uuid,integer,boolean) from public,anon,authenticated,service_role;

-- Preserve existing backend RPC contract: a boarding-only call cannot
-- accidentally trigger a natural lifespan transition even if enabled.
create or replace function animal_kingdom.admit_offline_boarding_batch(p_after uuid default null,p_limit integer default 50)
returns table(processed integer,admitted integer,next_after uuid)
language sql security definer set search_path=pg_catalog as $boarding$
  select b.processed,b.admitted,b.next_after from animal_kingdom.process_pet_maintenance_batch(p_after,p_limit,false) b;
$boarding$;

create or replace function animal_kingdom.run_boarding_tick()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $tick$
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
  select * into strict v_batch from animal_kingdom.process_pet_maintenance_batch(v_control.next_after,100,true);
  update animal_kingdom.boarding_scheduler_control
    set next_after=v_batch.next_after,last_tick_at=clock_timestamp(),
        last_processed=v_batch.processed,last_admitted=v_batch.admitted,last_memorialized=v_batch.memorialized
    where singleton;
  return jsonb_build_object('skipped',false,'processed',v_batch.processed,
    'admitted',v_batch.admitted,'memorialized',v_batch.memorialized,'sweep_complete',v_batch.next_after is null);
end $tick$;
-- Existing grants on the two replaced functions are retained.
