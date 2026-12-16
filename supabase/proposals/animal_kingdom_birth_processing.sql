-- Extend the existing maintenance tick. No additional schedule or public RPC.
alter table animal_kingdom.boarding_scheduler_control
  add column births_enabled boolean not null default false,
  add column last_litters integer not null default 0,
  add column last_birth_failures integer not null default 0;

alter table animal_kingdom.pet_pregnancies
  add column birth_attempted_at timestamptz,
  add column birth_error_state text;
create index pet_birth_queue on animal_kingdom.pet_pregnancies
  (birth_attempted_at nulls first,due_game_day,id) where completed_game_day is null;

-- Called under the tick advisory lock. Lock owners before pregnancies, as in
-- manual settlement. Never hold up the queue for a busy character.
create function animal_kingdom.process_due_litters()
returns table(litters integer, failures integer)
language plpgsql security invoker set search_path=pg_catalog as $$
declare
  today integer;
  h record;
begin
  litters:=0;
  failures:=0;
  if not exists(select 1 from animal_kingdom.boarding_scheduler_control
      where singleton and enabled and births_enabled) then return next; return; end if;
  select (game_year-1)*360+(game_month-1)*30+game_day-1 into strict today
    from public.rockmundo_game_date_at(now());
  for h in
    select x.id,x.breed_id from animal_kingdom.pet_pregnancies x
      join public.profiles p on p.id=x.owner_profile_id
      where x.completed_game_day is null and x.due_game_day<=today
      order by x.birth_attempted_at nulls first,x.due_game_day,x.id
      limit 20 for update of p skip locked
  loop
    perform 1 from animal_kingdom.pet_pregnancies where id=h.id and completed_game_day is null
      for update skip locked;
    if not found then continue; end if;
    begin
      case h.breed_id
        when 'dog:mixed' then perform animal_kingdom.complete_dog_birth(h.id);
        when 'hamster:syrian' then perform animal_kingdom.complete_pet_birth(h.id);
        else raise exception 'unsupported_birth_species';
      end case;
      update animal_kingdom.pet_pregnancies set birth_attempted_at=clock_timestamp(),birth_error_state=null where id=h.id;
      litters:=litters+1;
    exception when others then
      -- The subtransaction restores every sibling and its housing commitment.
      update animal_kingdom.pet_pregnancies set birth_attempted_at=clock_timestamp(),birth_error_state=sqlstate where id=h.id;
      failures:=failures+1;
    end;
  end loop;
  return next;
end $$;
revoke all on function animal_kingdom.process_due_litters() from public,anon,authenticated,service_role;

create or replace function animal_kingdom.run_boarding_tick()
returns jsonb language plpgsql security definer set search_path=pg_catalog as $tick$
declare
  v_control animal_kingdom.boarding_scheduler_control;
  v_batch record;
  births record;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('rockmundo:animal-kingdom:boarding-tick:v1',0)) then
    return jsonb_build_object('skipped',true,'reason','already_running');
  end if;
  select * into strict v_control from animal_kingdom.boarding_scheduler_control where singleton for update;
  if not v_control.enabled then
    return jsonb_build_object('skipped',true,'reason','disabled');
  end if;
  select * into strict births from animal_kingdom.process_due_litters();
  select * into strict v_batch from animal_kingdom.process_pet_maintenance_batch(v_control.next_after,100,true);
  update animal_kingdom.boarding_scheduler_control
    set last_litters=births.litters,last_birth_failures=births.failures,next_after=v_batch.next_after,last_tick_at=clock_timestamp(),
        last_processed=v_batch.processed,last_admitted=v_batch.admitted,last_memorialized=v_batch.memorialized
    where singleton;
  return jsonb_build_object('skipped',false,'litters',births.litters,'birth_failures',births.failures,'processed',v_batch.processed,
    'admitted',v_batch.admitted,'memorialized',v_batch.memorialized,'sweep_complete',v_batch.next_after is null);
end $tick$;
