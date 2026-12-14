-- Undeployed full-schema candidate; apply after animal skill write guard.
-- Independent switch; care and companion wellness work without skill rewards.
create table animal_kingdom.care_skill_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.care_skill_control(singleton) values(true);
alter table animal_kingdom.care_skill_control enable row level security;
revoke all on animal_kingdom.care_skill_control from public,anon,authenticated,service_role;

-- Profile-wide action throttle only, not another XP balance or reward ledger.
create table animal_kingdom.care_skill_cooldowns (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check(action in ('feed','play','wellness_check')),
  last_awarded_at timestamptz not null,
  primary key(profile_id,action)
);
alter table animal_kingdom.care_skill_cooldowns enable row level security;
revoke all on animal_kingdom.care_skill_cooldowns from public,anon,authenticated,service_role;

-- Auto-unlock only this explicitly approved learning-by-doing route.
-- Call the existing skill award function, not a second XP calculation.
create function animal_kingdom.award_one_care_skill(p_profile_id uuid,p_slug text,p_xp integer)
returns void language plpgsql security invoker set search_path=pg_catalog as $award$
begin
  if not animal_kingdom.animal_skill_prerequisites_met(p_profile_id,p_slug)
     or not public.skill_tier_unlocked(p_profile_id,p_slug) then return; end if;
  insert into public.skill_progress(profile_id,skill_slug,current_level,current_xp,required_xp)
    values(p_profile_id,p_slug,1,0,public.progression_skill_required_xp(1))
    on conflict(profile_id,skill_slug) do nothing;
  perform public._d10_award_skill_xp(p_profile_id,p_slug,p_xp);
end $award$;
revoke all on function animal_kingdom.award_one_care_skill(uuid,text,integer) from public,anon,authenticated,service_role;

-- Called only in the successful care transaction, under profile and pet locks.
create function animal_kingdom.award_care_skill_xp(p_profile_id uuid,p_pet_id uuid,p_action text,p_at timestamptz)
returns void language plpgsql security invoker set search_path=pg_catalog as $award$
declare
  v_hours integer;
begin
  if not exists(select 1 from animal_kingdom.care_skill_control where singleton and enabled) then return; end if;
  if auth.uid() is null or p_profile_id is distinct from public.current_active_player_profile_id() then return; end if;
  if not exists(select 1 from public.profiles where id=p_profile_id and user_id=auth.uid() and is_active and deleted_at is null and died_at is null) then return; end if;
  if p_action is null or p_action not in ('feed','play','wellness_check') then return; end if;
  if not exists(select 1 from public.player_pets p where p.id=p_pet_id and p.profile_id=p_profile_id
      and p.breed_id='hamster:syrian' and p.memorialized_at is null
      and case p_action when 'feed' then p.last_fed_at when 'play' then p.last_played_at else p.last_wellness_check_at end=p_at) then return; end if;
  if not animal_kingdom.animal_skill_prerequisites_met(p_profile_id,'animal_basic_care') then return; end if;
  v_hours:=case p_action when 'feed' then 8 when 'play' then 4 else 24 end;
  insert into animal_kingdom.care_skill_cooldowns(profile_id,action,last_awarded_at)
    values(p_profile_id,p_action,p_at)
    on conflict(profile_id,action) do update set last_awarded_at=excluded.last_awarded_at
    where animal_kingdom.care_skill_cooldowns.last_awarded_at<=excluded.last_awarded_at-make_interval(hours=>v_hours);
  if not found then return; end if;
  perform animal_kingdom.award_one_care_skill(p_profile_id,'animal_basic_care',case when p_action='wellness_check' then 10 else 5 end);
  if p_action='feed' then
    perform animal_kingdom.award_one_care_skill(p_profile_id,'animal_nutrition',10);
  elsif p_action='play' then
    perform animal_kingdom.award_one_care_skill(p_profile_id,'animal_behaviour',15);
  end if;
end $award$;
revoke all on function animal_kingdom.award_care_skill_xp(uuid,uuid,text,timestamptz) from public,anon,authenticated,service_role;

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
  if v_applied then
    perform animal_kingdom.award_care_skill_xp(p_profile_id,p_pet_id,p_action,v_now);
  end if;
  return v_applied;
end $$;

