-- Undeployed candidate. Benefits disabled independently of free care.
create table animal_kingdom.companion_benefit_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.companion_benefit_control(singleton) values(true);
alter table animal_kingdom.companion_benefit_control enable row level security;
revoke all on animal_kingdom.companion_benefit_control from public,anon,authenticated,service_role;

-- Existing wellness log is the receipt and cooldown store. Keep the catalog
-- entry inactive so the generic wellness RPC cannot award this benefit.
insert into public.wellness_activity_catalog
(slug,name,category,description,duration_minutes,cooldown_hours,stamina_cost,cost_cents,stat_effects,is_active)
values('pet-companionship-v1','Companion time','recovery','Earned only by successful pet play.',0,24,0,0,'{}'::jsonb,false);
-- The legacy log permits owner inserts. Reserve this receipt identity for
-- the trusted pet transaction without changing other wellness activity paths.
create policy pet_companionship_receipt_insert_guard on public.wellness_activity_log
as restrictive for insert to authenticated
with check(catalog_slug<>'pet-companionship-v1' and catalog_id not in
(select id from public.wellness_activity_catalog where slug='pet-companionship-v1'));

-- Called only after successful play while the care transaction holds the
-- profile and pet locks. No independently callable reward/claim endpoint.
create function animal_kingdom.apply_companion_benefit(p_profile_id uuid,p_pet_id uuid,p_at timestamptz)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $benefit$
declare
  p public.profiles;
  v_pet public.player_pets;
  v_catalog uuid;
  v_gain integer;
  v_happiness integer;
  v_mood integer;
  v_stress integer;
  v_fatigue integer;
begin
  if not exists(select 1 from animal_kingdom.companion_benefit_control where singleton and enabled) then return false; end if;
  if auth.uid() is null or p_profile_id is distinct from public.current_active_player_profile_id() then return false; end if;
  select * into p from public.profiles where id=p_profile_id and user_id=auth.uid() and is_active and deleted_at is null and died_at is null for update;
  if not found then return false; end if;
  select * into v_pet from public.player_pets where id=p_pet_id and profile_id=p_profile_id and breed_id='hamster:syrian' and memorialized_at is null and last_played_at=p_at for update;
  if not found or v_pet.last_fed_at is null or v_pet.last_fed_at>p_at or v_pet.last_fed_at<p_at-interval '12 hours' then return false; end if;
  if not animal_kingdom.has_approved_housing(p_profile_id) or exists(select 1 from animal_kingdom.emergency_boarding where pet_id=p_pet_id and returned_at is null) then return false; end if;
  select id into v_catalog from public.wellness_activity_catalog where slug='pet-companionship-v1' and not is_active;
  if not found then return false; end if;
  -- Profile-wide rolling 24 hours, not per pet; respect existing wellness cap.
  if exists(select 1 from public.wellness_activity_log where profile_id=p_profile_id and catalog_slug='pet-companionship-v1' and performed_at>p_at-interval '24 hours')
    or (select count(*) from public.wellness_activity_log where profile_id=p_profile_id and performed_at>=p_at-interval '24 hours')>=8 then return false; end if;
  v_gain:=case when v_pet.bond>=50 then 2 else 1 end;
  v_happiness:=least(100,p.happiness+v_gain);
  v_mood:=least(100,p.mood+v_gain);
  v_stress:=greatest(0,p.stress-v_gain);
  v_fatigue:=greatest(0,p.fatigue-v_gain);
  -- Match the existing wellness activity score and legacy mood mirror.
  update public.profiles set happiness=v_happiness,mood=v_mood,stress=v_stress,fatigue=v_fatigue,
    overall_wellness=least(100,greatest(0,round((coalesce(p.health,80)+coalesce(p.energy,80)+v_mood+
    coalesce(p.physical_health,80)+v_happiness+coalesce(p.sleep_quality,72)+coalesce(p.nutrition,68)+
    coalesce(p.fitness,55)+coalesce(p.motivation,72)+(100-v_stress)+(100-v_fatigue)+
    (100-coalesce(p.burnout_risk,18)))/12.0)::integer))
    where id=p_profile_id;
  insert into public.wellness_activity_log(user_id,profile_id,catalog_id,catalog_slug,category,performed_at,completed_at,cooldown_until,stat_delta,cost_cents)
  values(p.user_id,p_profile_id,v_catalog,'pet-companionship-v1','recovery',p_at,p_at,p_at+interval '24 hours',
    jsonb_build_object('happiness',v_happiness-p.happiness,'mood',v_mood-p.mood,'stress',v_stress-p.stress,'fatigue',v_fatigue-p.fatigue),0);
  return true;
end $benefit$;
revoke all on function animal_kingdom.apply_companion_benefit(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;

create or replace function animal_kingdom.perform_basic_care(p_profile_id uuid,p_pet_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_now timestamptz;
  v_pet public.player_pets;
  v_rule public.pet_species_care_rules;
  v_energy integer;
  v_applied boolean;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  if p_action is null or p_action not in ('feed','play','wellness_check') or p_pet_id is null then
    raise exception 'invalid_care_action' using errcode='22023';
  end if;
  select * into v_pet from public.player_pets pp where pp.id=p_pet_id and pp.profile_id=p_profile_id and pp.breed_id='hamster:syrian' and pp.memorialized_at is null for update;
  if not found then raise exception 'pet_not_found' using errcode='42501'; end if;
  select * into v_rule from public.pet_species_care_rules where species='hamster' and pilot_enabled for share;
  if not found then raise exception 'pet_care_unavailable'; end if;
  if not animal_kingdom.has_approved_housing(p_profile_id)
    or exists(select 1 from animal_kingdom.emergency_boarding eb where eb.pet_id=p_pet_id and eb.returned_at is null) then
    raise exception 'pet_care_requires_home';
  end if;
  v_now:=clock_timestamp();
  if p_action='feed' then
    update public.player_pets set last_fed_at=v_now where id=p_pet_id
      and (last_fed_at is null or last_fed_at<=v_now-make_interval(hours=>v_rule.feed_hours));
  elsif p_action='wellness_check' then
    update public.player_pets set last_wellness_check_at=v_now where id=p_pet_id
      and (last_wellness_check_at is null or last_wellness_check_at<=v_now-interval '24 hours');
  else
    v_energy:=public.pet_recovered_energy(v_pet.energy_after_play,v_pet.last_played_at,v_now,v_rule.energy_recovery_per_hour);
    if v_energy<v_rule.play_energy_cost then return false; end if;
    update public.player_pets set last_played_at=v_now,bond=least(100,bond+v_rule.bond_per_play),
      energy_after_play=v_energy-v_rule.play_energy_cost where id=p_pet_id
      and (last_played_at is null or last_played_at<=v_now-make_interval(hours=>v_rule.play_hours));
  end if;
  v_applied:=found;
  if v_applied and p_action='play' then
    perform animal_kingdom.apply_companion_benefit(p_profile_id,p_pet_id,v_now);
  end if;
  return v_applied;
end $$;

-- Owner-only profile-wide reward history and cap status. Read only, never a claim.
create function animal_kingdom.companion_benefit_status(p_profile_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $status$
declare
  v_now timestamptz:=clock_timestamp();
  v_enabled boolean;
  v_catalog uuid;
  v_last record;
  v_next timestamptz;
  v_status text;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id()
    or not exists(select 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid() and p.is_active and p.deleted_at is null and p.died_at is null) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  select enabled into v_enabled from animal_kingdom.companion_benefit_control where singleton;
  select id into v_catalog from public.wellness_activity_catalog where slug='pet-companionship-v1' and not is_active;
  select performed_at,stat_delta into v_last from public.wellness_activity_log
    where profile_id=p_profile_id and catalog_id=v_catalog and catalog_slug='pet-companionship-v1'
    order by performed_at desc,id desc limit 1;
  v_next:=v_last.performed_at+interval '24 hours';
  v_status:=case when not coalesce(v_enabled,false) or v_catalog is null then 'disabled'
    when v_next>v_now then 'cooldown'
    when (select count(*) from public.wellness_activity_log where profile_id=p_profile_id and performed_at>=v_now-interval '24 hours')>=8 then 'wellness_cap'
    else 'within_limit' end;
  return jsonb_build_object('status',v_status,'next_reward_at',case when v_status='cooldown' then v_next else null end,
    'last_reward',case when v_last.performed_at is not null then jsonb_build_object('earned_at',v_last.performed_at,
    'happiness',v_last.stat_delta->'happiness','mood',v_last.stat_delta->'mood','stress',v_last.stat_delta->'stress') || case when v_last.stat_delta ? 'fatigue' then jsonb_build_object('fatigue',v_last.stat_delta->'fatigue') else '{}'::jsonb end else null end);
end $status$;
revoke all on function animal_kingdom.companion_benefit_status(uuid) from public,anon,authenticated,service_role;
grant execute on function animal_kingdom.companion_benefit_status(uuid) to authenticated;

create function public.get_pet_companion_benefit_status(p_profile_id uuid)
returns jsonb language sql security invoker set search_path=pg_catalog as $status$
  select animal_kingdom.companion_benefit_status(p_profile_id);
$status$;
revoke all on function public.get_pet_companion_benefit_status(uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_pet_companion_benefit_status(uuid) to authenticated;
