-- Undeployed candidate: optional positive-only personality effects.
-- No trait increases feeding needs, energy cost, cooldown, decay or mortality.
create table animal_kingdom.personality_effect_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.personality_effect_control(singleton) values(true);
alter table animal_kingdom.personality_effect_control enable row level security;
revoke all on animal_kingdom.personality_effect_control from public,anon,authenticated,service_role;

-- Version 1 balancing: all baseline gains remain intact. Only these three
-- traits have mechanics in this candidate; other traits remain descriptive.
create function animal_kingdom.personality_bonus_v1(p_trait text,p_kind text,p_bond integer)
returns integer language sql immutable security invoker set search_path=pg_catalog as $bonus$
  select case
    when p_kind='confidence' and p_trait='curious' then 1
    when p_kind='confidence' and p_trait='shy' and p_bond>=75 then 1
    when p_kind='bond' and p_trait='affectionate' then 1
    else 0 end;
$bonus$;
revoke all on function animal_kingdom.personality_bonus_v1(text,text,integer) from public,anon,authenticated,service_role;

-- Private internal lookup; only the existing authorized care transaction
-- supplies pet ID and bond, after profile/pet/housing checks.
create function animal_kingdom.personality_bonus(p_pet_id uuid,p_kind text,p_bond integer)
returns integer language sql stable security invoker set search_path=pg_catalog as $bonus$
  select coalesce((
    select animal_kingdom.personality_bonus_v1(t.trait,p_kind,p_bond)
    from public.pet_personalities t join public.player_pets p on p.id=t.pet_id
    join animal_kingdom.personality_effect_control c on c.singleton and c.enabled
    where t.pet_id=p_pet_id and t.assignment_version=1
      and p.breed_id='hamster:syrian' and p.memorialized_at is null
  ),0);
$bonus$;
revoke all on function animal_kingdom.personality_bonus(uuid,text,integer) from public,anon,authenticated,service_role;

create or replace function animal_kingdom.record_enrichment_training(p_profile_id uuid,p_pet_id uuid,p_at timestamptz)
returns void language plpgsql security invoker set search_path=pg_catalog as $training$
declare
  v_pet public.player_pets;
  v_gain integer;
begin
  if not exists(select 1 from animal_kingdom.enrichment_training_control where singleton and enabled) then return; end if;
  if auth.uid() is null or p_profile_id is distinct from public.current_active_player_profile_id() then return; end if;
  if not exists(select 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active and p.deleted_at is null and p.died_at is null) then return; end if;
  select * into v_pet from public.player_pets where id=p_pet_id and profile_id=p_profile_id
    and breed_id='hamster:syrian' and memorialized_at is null and last_played_at=p_at;
  if not found then return; end if;
  -- A recently fed companion may choose to engage. No missed-session penalty.
  if v_pet.last_fed_at is null or v_pet.last_fed_at>p_at or v_pet.last_fed_at<p_at-interval '12 hours'
    or not animal_kingdom.has_approved_housing(p_profile_id)
    or exists(select 1 from animal_kingdom.emergency_boarding where pet_id=p_pet_id and returned_at is null) then return; end if;
  v_gain:=case when v_pet.bond>=50 then 3 else 2 end;
  v_gain:=v_gain+animal_kingdom.personality_bonus(p_pet_id,'confidence',v_pet.bond);
  insert into animal_kingdom.pet_enrichment_progress(pet_id,confidence,sessions,last_session_at)
    values(p_pet_id,v_gain,1,p_at)
    on conflict(pet_id) do update set
      confidence=least(100,animal_kingdom.pet_enrichment_progress.confidence+v_gain),
      sessions=least(100,animal_kingdom.pet_enrichment_progress.sessions+1),
      last_session_at=excluded.last_session_at
    where animal_kingdom.pet_enrichment_progress.last_session_at<=excluded.last_session_at-interval '4 hours'
      and animal_kingdom.pet_enrichment_progress.confidence<100;
end $training$;
revoke all on function animal_kingdom.record_enrichment_training(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;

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
    update public.player_pets set last_played_at=v_now,bond=least(100,bond+v_rule.bond_per_play+animal_kingdom.personality_bonus(p_pet_id,'bond',v_pet.bond)),
      energy_after_play=v_energy-v_rule.play_energy_cost where id=p_pet_id
      and (last_played_at is null or last_played_at<=v_now-make_interval(hours=>v_rule.play_hours));
  end if;
  v_applied:=found;
  if v_applied and p_action='play' then
    perform animal_kingdom.apply_companion_benefit(p_profile_id,p_pet_id,v_now);
    perform animal_kingdom.record_enrichment_training(p_profile_id,p_pet_id,v_now);
  end if;
  if v_applied then
    perform animal_kingdom.award_care_skill_xp(p_profile_id,p_pet_id,p_action,v_now);
  end if;
  return v_applied;
end $$;

