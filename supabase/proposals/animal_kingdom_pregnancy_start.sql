-- Undeployed internal game transaction; no public RPC or scheduler.
-- Do not enable until birth settlement and emergency nursery are verified.
create table animal_kingdom.pregnancy_start_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false
);
insert into animal_kingdom.pregnancy_start_control(singleton) values(true);
alter table animal_kingdom.pregnancy_start_control enable row level security;
revoke all on animal_kingdom.pregnancy_start_control from public,anon,authenticated,service_role;

-- Snapshot the source genes so a later parental deletion does not change
-- inheritance. Private server records; no client reads or writes.
create table animal_kingdom.pregnancy_genome_snapshots (
  pregnancy_id uuid primary key references animal_kingdom.pet_pregnancies(id) on delete cascade,
  maternal_genome jsonb not null,
  paternal_genome jsonb not null
);
alter table animal_kingdom.pregnancy_genome_snapshots enable row level security;
revoke all on animal_kingdom.pregnancy_genome_snapshots from public,anon,authenticated,service_role;

create function animal_kingdom.start_pet_pregnancy(p_actor uuid,p_invitation uuid)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $start$
declare
  v animal_kingdom.breeding_invitations;
  h animal_kingdom.pet_pregnancies;
  s animal_kingdom.offspring_space_reservations;
  mother animal_kingdom.pet_genomes;
  father animal_kingdom.pet_genomes;
  rule animal_kingdom.breeding_rules;
  litter animal_kingdom.litter_planning_rules;
  gestation integer;
  v_rate numeric;
  v_today integer;
  v_count integer;
  g record;
  v_id uuid;
  v_size integer;
  blockers text[];
begin
  perform 1 from animal_kingdom.pregnancy_start_control where singleton and enabled for share;
  if not found then raise exception 'pregnancy_start_disabled'; end if;
  if not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_actor_required' using errcode='42501'; end if;
  perform 1 from animal_kingdom.breeding_invitation_control where singleton and enabled for share;
  if not found then raise exception 'breeding_invitations_disabled'; end if;
  perform 1 from animal_kingdom.litter_planning_control where singleton and enabled for share;
  if not found then raise exception 'litter_planning_disabled'; end if;
  -- Calendar before profile locks, consistent with the lifecycle sweep.
  lock table public.game_calendar_config in share mode;
  select * into v from animal_kingdom.breeding_invitations where id=p_invitation;
  if not found or p_actor not in(v.sender_profile_id,v.recipient_profile_id) then
    raise exception 'invitation_not_available' using errcode='42501';
  end if;
  perform 1 from public.profiles where id in(v.sender_profile_id,v.recipient_profile_id) order by id for update;
  perform 1 from public.player_pets where id in(v.sender_pet_id,v.recipient_pet_id) order by id for update;
  select * into v from animal_kingdom.breeding_invitations where id=p_invitation for update;
  if not found or not animal_kingdom.invitation_actor(p_actor) then raise exception 'invitation_not_available' using errcode='42501'; end if;
  -- Retrying a successful start cannot make a second pregnancy or reroll.
  select * into h from animal_kingdom.pet_pregnancies where invitation_id=p_invitation;
  if found then
    if h.owner_profile_id<>p_actor then raise exception 'pregnancy_unavailable' using errcode='42501'; end if;
    if not exists(select 1 from animal_kingdom.pregnancy_genome_snapshots where pregnancy_id=h.id)
      or (h.completed_game_day is null and not exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=h.id)) then
      raise exception 'pregnancy_record_review_required';
    end if;
    return h.id;
  end if;
  if v.state<>'accepted' or v.expires_at<=clock_timestamp() then raise exception 'accepted_consent_required'; end if;
  if animal_kingdom.invitation_pair_current(v.sender_profile_id,v.recipient_profile_id,v.sender_pet_id,v.recipient_pet_id) is distinct from true then
    raise exception 'invitation_pair_unavailable';
  end if;
  select * into strict mother from animal_kingdom.pet_genomes where pet_id in(v.sender_pet_id,v.recipient_pet_id) and sex='female';
  select * into strict father from animal_kingdom.pet_genomes where pet_id in(v.sender_pet_id,v.recipient_pet_id) and sex='male';
  if not exists(select 1 from public.player_pets where id=mother.pet_id and profile_id=p_actor) then
    raise exception 'mother_owner_required' using errcode='42501';
  end if;
  -- Only the five legacy integration placeholders are replaced by concrete
  -- checks in this transaction. All present and future actual blockers remain.
  blockers:=animal_kingdom.breeding_pair_blockers(mother.pet_id,father.pet_id);
  if blockers is null or exists(select 1 from unnest(blockers) x(code) where code is null or code not in
    ('breeding_release_locked','owner_consent_not_implemented','offspring_capacity_not_implemented','recovery_history_not_implemented','breeding_housing_review_required')) then
    raise exception 'breeding_pair_not_eligible';
  end if;
  if animal_kingdom.has_approved_housing(p_actor) is distinct from true
    or animal_kingdom.has_approved_housing((select profile_id from public.player_pets where id=father.pet_id)) is distinct from true then
    raise exception 'parent_housing_unavailable';
  end if;
  if animal_kingdom.pet_recovery_blockers(mother.pet_id) is distinct from array[]::text[] then raise exception 'recovery_review_required'; end if;
  if not exists(select 1 from animal_kingdom.pet_inheritance_distribution(mother.pet_id,father.pet_id))
    or exists(select 1 from animal_kingdom.pet_inheritance_distribution(mother.pet_id,father.pet_id) where not supported) then
    raise exception 'offspring_appearance_review_required';
  end if;
  select * into strict rule from animal_kingdom.breeding_rules where breed_id='hamster:syrian' for share;
  select * into strict litter from animal_kingdom.litter_planning_rules where breed_id='hamster:syrian' for share;
  select gestation_game_days into strict gestation from animal_kingdom.gestation_rules where breed_id='hamster:syrian' for share;
  select * into s from animal_kingdom.offspring_space_reservations where invitation_id=p_invitation for update;
  if not found or s.profile_id<>p_actor or s.mother_pet_id<>mother.pet_id or s.expires_at<=clock_timestamp()
    or s.reserved_slots<>litter.maximum_offspring then raise exception 'tentative_space_required'; end if;
  select count(*)::integer,min(real_world_days_per_game_month::numeric) into v_count,v_rate from public.game_calendar_config where is_active;
  if v_count<>1 or v_rate is null or v_rate<1 then raise exception 'calendar_review_required'; end if;
  select * into strict g from public.rockmundo_game_date_at(now());
  v_today:=(g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1;
  v_id:=gen_random_uuid();
  v_size:=litter.minimum_offspring+mod(('x'||substr(md5('rockmundo:litter:v1:'||v_id::text),1,8))::bit(32)::bigint,
    litter.maximum_offspring-litter.minimum_offspring+1)::integer;
  insert into animal_kingdom.pet_pregnancies(id,invitation_id,mother_pet_id,father_pet_id,owner_profile_id,breed_id,
    calendar_days_per_month,started_game_day,gestation_game_days,recovery_game_days,expected_offspring)
    values(v_id,p_invitation,mother.pet_id,father.pet_id,p_actor,'hamster:syrian',v_rate,v_today,gestation,rule.recovery_days,v_size);
  insert into animal_kingdom.pregnancy_genome_snapshots values(v_id,to_jsonb(mother),to_jsonb(father));
  -- Any failure rolls back the record, snapshots and capacity conversion.
  if animal_kingdom.commit_pregnancy_space(p_actor,v_id) is distinct from litter.maximum_offspring then
    raise exception 'pregnancy_space_conversion_failed';
  end if;
  return v_id;
end $start$;
revoke all on function animal_kingdom.start_pet_pregnancy(uuid,uuid) from public,anon,authenticated,service_role;
