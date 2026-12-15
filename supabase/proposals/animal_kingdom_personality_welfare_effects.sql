-- Undeployed follow-up to personality_effects; same default-off switch.
-- Positive-only, provisional game balance. No care interval/floor changes.
create function animal_kingdom.personality_welfare_bonus_v1(p_trait text,p_kind text)
returns integer language sql immutable security invoker set search_path=pg_catalog as $bonus$
  select case
    when p_trait='playful' and p_kind='happiness' then 2
    when p_trait='independent' and p_kind='happiness_decay' then 1
    when p_trait='energetic' and p_kind='energy_recovery' then 2
    when p_trait='calm' and p_kind='play_cost' then 2
    else 0 end;
$bonus$;
revoke all on function animal_kingdom.personality_welfare_bonus_v1(text,text) from public,anon,authenticated,service_role;

-- Read-only shared calculator. Explicit active owner check before private
-- switch lookup; no other pet's traits or modifiers are disclosed.
create function animal_kingdom.personality_welfare_bonus(p_pet_id uuid,p_kind text)
returns integer language sql stable security definer set search_path=pg_catalog as $bonus$
  select coalesce((
    select animal_kingdom.personality_welfare_bonus_v1(t.trait,p_kind)
    from public.pet_personalities t
    join public.player_pets pp on pp.id=t.pet_id
    join public.profiles p on p.id=pp.profile_id
    join animal_kingdom.personality_effect_control c on c.singleton and c.enabled
    where t.pet_id=p_pet_id and t.assignment_version=1
      and pp.breed_id='hamster:syrian' and pp.memorialized_at is null
      and p.id=public.current_active_player_profile_id() and p.user_id=auth.uid()
      and p.is_active and p.deleted_at is null and p.died_at is null
  ),0);
$bonus$;
revoke all on function animal_kingdom.personality_welfare_bonus(uuid,text) from public,anon,authenticated,service_role;
grant execute on function animal_kingdom.personality_welfare_bonus(uuid,text) to authenticated;

create or replace function public.get_pet_welfare(p_profile_id uuid)
returns table(pet_id uuid,nutrition integer,happiness integer,bond integer,feed_ready boolean,play_ready boolean)
language sql stable security invoker set search_path=pg_catalog as $$
  select pp.id,
    greatest(r.nutrition_floor,100-least(100,greatest(0,floor(extract(epoch from (now()-coalesce(pp.last_fed_at,pp.adopted_at)))/3600)*r.nutrition_decay_per_hour))::integer),
    least(100,greatest(r.happiness_floor,100-least(100,greatest(0,floor(extract(epoch from (now()-coalesce(pp.last_played_at,pp.adopted_at)))/3600)*greatest(1,r.happiness_decay_per_hour-animal_kingdom.personality_welfare_bonus(pp.id,'happiness_decay'))))::integer+case when pp.last_played_at is not null then animal_kingdom.personality_welfare_bonus(pp.id,'happiness') else 0 end)),
    pp.bond,
    pp.last_fed_at is null or pp.last_fed_at<=now()-make_interval(hours=>r.feed_hours),
    (pp.last_played_at is null or pp.last_played_at<=now()-make_interval(hours=>r.play_hours))
      and public.pet_recovered_energy(pp.energy_after_play,pp.last_played_at,now(),r.energy_recovery_per_hour+animal_kingdom.personality_welfare_bonus(pp.id,'energy_recovery'))>=greatest(1,r.play_energy_cost-animal_kingdom.personality_welfare_bonus(pp.id,'play_cost'))
  from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
  join public.pet_species_care_rules r on r.species=b.species
  where pp.profile_id=p_profile_id and pp.profile_id=public.current_active_player_profile_id()
    and pp.breed_id='hamster:syrian' and pp.memorialized_at is null and r.pilot_enabled;
$$;

create or replace function public.get_pet_health(p_profile_id uuid)
returns table(pet_id uuid,health integer,energy integer,wellness_check_ready boolean,last_wellness_check_at timestamptz)
language sql stable security invoker set search_path=pg_catalog as $$
  select pp.id,100,
    public.pet_recovered_energy(pp.energy_after_play,pp.last_played_at,now(),r.energy_recovery_per_hour+animal_kingdom.personality_welfare_bonus(pp.id,'energy_recovery')),
    pp.last_wellness_check_at is null or pp.last_wellness_check_at<=now()-interval '24 hours',
    pp.last_wellness_check_at
  from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
  join public.pet_species_care_rules r on r.species=b.species
  where pp.profile_id=p_profile_id and pp.profile_id=public.current_active_player_profile_id()
    and pp.breed_id='hamster:syrian' and pp.memorialized_at is null and r.pilot_enabled;
$$;

create or replace function animal_kingdom.perform_basic_care(p_profile_id uuid,p_pet_id uuid,p_action text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_now timestamptz;
  v_pet public.player_pets;
  v_rule public.pet_species_care_rules;
  v_energy integer;
  v_play_cost integer;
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
    v_play_cost:=greatest(1,v_rule.play_energy_cost-animal_kingdom.personality_welfare_bonus(p_pet_id,'play_cost'));
    v_energy:=public.pet_recovered_energy(v_pet.energy_after_play,v_pet.last_played_at,v_now,v_rule.energy_recovery_per_hour+animal_kingdom.personality_welfare_bonus(p_pet_id,'energy_recovery'));
    if v_energy<v_play_cost then return false; end if;
    update public.player_pets set last_played_at=v_now,bond=least(100,bond+v_rule.bond_per_play+animal_kingdom.personality_bonus(p_pet_id,'bond',v_pet.bond)),
      energy_after_play=v_energy-v_play_cost where id=p_pet_id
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

