-- Private undeployed fictional temperament inheritance. Not animal genetics advice.
-- 35% maternal, 35% paternal, 30% independent (uniform over all seven traits).
-- The independent branch may happen to match a parent; traits are not mutations.
create function animal_kingdom.inherited_personality_v1(p_mother text,p_father text,p_draw integer,p_independent integer)
returns text language sql immutable strict security invoker set search_path=pg_catalog as $trait$
  select case when p_mother=any(traits) and p_father=any(traits)
    and p_draw between 0 and 99 and p_independent between 0 and 6
    then case when p_draw<35 then p_mother when p_draw<70 then p_father else traits[p_independent+1] end
    else null end
  from (select array['playful','curious','shy','affectionate','independent','energetic','calm']::text[] traits) s;
$trait$;
revoke all on function animal_kingdom.inherited_personality_v1(text,text,integer,integer) from public,anon,authenticated,service_role;

create table animal_kingdom.pregnancy_personality_snapshots (
  pregnancy_id uuid primary key references animal_kingdom.pet_pregnancies(id) on delete cascade,
  maternal_trait text not null,
  paternal_trait text not null,
  model_version integer not null default 1 check(model_version=1),
  check(animal_kingdom.inherited_personality_v1(maternal_trait,paternal_trait,0,0) is not null)
);
alter table animal_kingdom.pregnancy_personality_snapshots enable row level security;
revoke all on animal_kingdom.pregnancy_personality_snapshots from public,anon,authenticated,service_role;

create table animal_kingdom.offspring_personality_plans (
  pregnancy_id uuid not null,
  ordinal integer not null,
  trait text not null check(trait in ('playful','curious','shy','affectionate','independent','energetic','calm')),
  model_version integer not null default 1 check(model_version=1),
  primary key(pregnancy_id,ordinal),
  foreign key(pregnancy_id,ordinal) references animal_kingdom.offspring_plans(pregnancy_id,ordinal) on delete cascade
);
alter table animal_kingdom.offspring_personality_plans enable row level security;
revoke all on animal_kingdom.offspring_personality_plans from public,anon,authenticated,service_role;

create trigger protect_personality_snapshot before update on animal_kingdom.pregnancy_personality_snapshots
for each row execute function animal_kingdom.protect_offspring_plan();
create trigger protect_offspring_personality before update on animal_kingdom.offspring_personality_plans
for each row execute function animal_kingdom.protect_offspring_plan();

create function animal_kingdom.plan_offspring_personalities(p_pregnancy uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog as $plan$
declare
  h animal_kingdom.pet_pregnancies;
  s animal_kingdom.pregnancy_personality_snapshots;
  m text;
  f text;
  i integer;
  v_trait text;
begin
  select * into h from animal_kingdom.pet_pregnancies where id=p_pregnancy for update;
  if not found or h.completed_game_day is not null then raise exception 'offspring_personality_unavailable'; end if;
  if (select count(*) from animal_kingdom.offspring_plans where pregnancy_id=h.id)<>h.expected_offspring then raise exception 'offspring_plan_count_invalid'; end if;
  select * into s from animal_kingdom.pregnancy_personality_snapshots where pregnancy_id=h.id;
  if not found then
    -- Only capture while starting; never fabricate a missing parent trait.
    select trait into strict m from public.pet_personalities where pet_id=h.mother_pet_id and assignment_version=1;
    select trait into strict f from public.pet_personalities where pet_id=h.father_pet_id and assignment_version=1;
    insert into animal_kingdom.pregnancy_personality_snapshots(pregnancy_id,maternal_trait,paternal_trait)
      values(h.id,m,f) returning * into s;
  end if;
  for i in 1..h.expected_offspring loop
    v_trait:=animal_kingdom.inherited_personality_v1(s.maternal_trait,s.paternal_trait,
      mod(animal_kingdom.offspring_draw_v1(h.id,i,'personality-source'),100)::integer,
      mod(animal_kingdom.offspring_draw_v1(h.id,i,'personality-independent'),7)::integer);
    if v_trait is null then raise exception 'offspring_personality_invalid'; end if;
    insert into animal_kingdom.offspring_personality_plans(pregnancy_id,ordinal,trait)
      values(h.id,i,v_trait) on conflict(pregnancy_id,ordinal) do nothing;
    if (select trait from animal_kingdom.offspring_personality_plans where pregnancy_id=h.id and ordinal=i) is distinct from v_trait then
      raise exception 'offspring_personality_mismatch';
    end if;
  end loop;
  if (select count(*) from animal_kingdom.offspring_personality_plans where pregnancy_id=h.id)<>h.expected_offspring then raise exception 'offspring_personality_count_invalid'; end if;
  return h.expected_offspring;
end $plan$;
revoke all on function animal_kingdom.plan_offspring_personalities(uuid) from public,anon,authenticated,service_role;

create or replace function animal_kingdom.start_pet_pregnancy(p_actor uuid,p_invitation uuid)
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
    if (select count(*) from animal_kingdom.offspring_plans where pregnancy_id=h.id)<>h.expected_offspring then
      raise exception 'offspring_plan_count_invalid';
    end if;
    if (select count(*) from animal_kingdom.offspring_personality_plans where pregnancy_id=h.id)<>h.expected_offspring then
      raise exception 'offspring_personality_count_invalid';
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
  if animal_kingdom.plan_pet_offspring(v_id) is distinct from v_size then raise exception 'offspring_plan_count_invalid'; end if;
  if animal_kingdom.plan_offspring_personalities(v_id) is distinct from v_size then raise exception 'offspring_personality_count_invalid'; end if;
  return v_id;
end $start$;
revoke all on function animal_kingdom.start_pet_pregnancy(uuid,uuid) from public,anon,authenticated,service_role;
