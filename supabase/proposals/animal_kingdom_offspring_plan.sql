-- Undeployed fictional offspring planning; no animal rows or birth transaction.
-- Stable per pregnancy and ordinal, independent random streams for each locus.
create table animal_kingdom.offspring_plans (
  pregnancy_id uuid not null references animal_kingdom.pet_pregnancies(id) on delete cascade,
  ordinal integer not null check(ordinal between 1 and 32),
  offspring_id uuid not null unique,
  model_version integer not null default 1 check(model_version=1),
  pigment_mutation text not null check(pigment_mutation in ('none','maternal','paternal')),
  sex text not null check(sex in ('female','male')),
  pigment_a integer not null check(pigment_a between 1 and 4),
  pigment_b integer not null check(pigment_b between pigment_a and 4),
  band_a boolean not null,
  band_b boolean not null,
  coat_id text not null check(coat_id in ('golden','cream','cinnamon','black','golden-banded','cream-banded')),
  min_days integer not null check(min_days>0),
  max_days integer not null check(max_days>=min_days),
  lifespan_game_days integer not null check(lifespan_game_days between min_days and max_days),
  primary key(pregnancy_id,ordinal),
  check(coat_id is not distinct from animal_kingdom.genome_coat_v1(pigment_a,pigment_b,band_a,band_b))
);
alter table animal_kingdom.offspring_plans enable row level security;
revoke all on animal_kingdom.offspring_plans from public,anon,authenticated,service_role;

create function animal_kingdom.offspring_draw_v1(p_pregnancy uuid,p_ordinal integer,p_stream text)
returns bigint language sql immutable strict security invoker set search_path=pg_catalog as $draw$
  select ('x'||substr(md5('rockmundo:offspring:v1:'||p_pregnancy::text||':'||p_ordinal::text||':'||p_stream),1,8))::bit(32)::bigint;
$draw$;
revoke all on function animal_kingdom.offspring_draw_v1(uuid,integer,text) from public,anon,authenticated,service_role;

-- Run inside the pregnancy-start transaction, after capacity conversion.
-- No caller-supplied litter size, trait values or animal IDs.
create function animal_kingdom.plan_pet_offspring(p_pregnancy uuid)
returns integer language plpgsql security invoker set search_path=pg_catalog as $plan$
declare
  h animal_kingdom.pet_pregnancies;
  s animal_kingdom.pregnancy_genome_snapshots;
  m animal_kingdom.pet_genomes;
  f animal_kingdom.pet_genomes;
  i integer;
  a integer;
  b integer;
  ab boolean;
  bb boolean;
  coat text;
  lo integer;
  hi integer;
  days integer;
  child_id uuid;
  child_sex text;
  mutation text;
  existing animal_kingdom.offspring_plans;
begin
  select * into h from animal_kingdom.pet_pregnancies where id=p_pregnancy for update;
  if not found or h.completed_game_day is not null then raise exception 'offspring_plan_unavailable'; end if;
  select * into strict s from animal_kingdom.pregnancy_genome_snapshots where pregnancy_id=p_pregnancy;
  m:=jsonb_populate_record(null::animal_kingdom.pet_genomes,s.maternal_genome);
  f:=jsonb_populate_record(null::animal_kingdom.pet_genomes,s.paternal_genome);
  if m.pet_id is distinct from h.mother_pet_id or f.pet_id is distinct from h.father_pet_id
    or m.model_version is distinct from 1 or f.model_version is distinct from 1
    or m.sex is distinct from 'female' or f.sex is distinct from 'male'
    or not exists(select 1 from animal_kingdom.pregnancy_space_commitments where pregnancy_id=h.id and reserved_slots>=h.expected_offspring) then
    raise exception 'offspring_plan_snapshot_invalid';
  end if;
  -- The first immutable sibling records the original range for retries.
  select o.min_days,o.max_days into lo,hi from animal_kingdom.offspring_plans o
    where o.pregnancy_id=h.id and o.ordinal=1;
  if not found then
    select ceil(br.lifespan_min_years*360)::integer,floor(br.lifespan_max_years*360)::integer
      into strict lo,hi from public.pet_breeds br where br.id=h.breed_id for share;
    if hi<lo then raise exception 'invalid_offspring_lifespan_range'; end if;
  end if;
  for i in 1..h.expected_offspring loop
    days:=lo+mod(animal_kingdom.offspring_draw_v1(h.id,i,'lifespan'),hi-lo+1)::integer;
    a:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'maternal-pigment'),2)=0 then m.pigment_a else m.pigment_b end;
    b:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'paternal-pigment'),2)=0 then f.pigment_a else f.pigment_b end;
    ab:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'maternal-band'),2)=0 then m.band_a else m.band_b end;
    bb:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'paternal-band'),2)=0 then f.band_a else f.band_b end;
    -- Mutate before sorting so the original parental side remains known.
    mutation:=case mod(animal_kingdom.offspring_draw_v1(h.id,i,'pigment-mutation'),512)
      when 0 then 'maternal' when 1 then 'paternal' else 'none' end;
    if mutation='maternal' then a:=animal_kingdom.swap_pigment_v1(a);
    elsif mutation='paternal' then b:=animal_kingdom.swap_pigment_v1(b);
    end if;
    coat:=animal_kingdom.genome_coat_v1(a,b,ab,bb);
    if coat is null then raise exception 'offspring_coat_unsupported'; end if;
    child_id:=md5('rockmundo:offspring-id:v1:'||h.id::text||':'||i::text)::uuid;
    child_sex:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'sex'),2)=0 then 'female' else 'male' end;
    insert into animal_kingdom.offspring_plans(pregnancy_id,ordinal,offspring_id,sex,pigment_a,pigment_b,band_a,band_b,coat_id,min_days,max_days,lifespan_game_days,pigment_mutation)
      values(h.id,i,child_id,child_sex,least(a,b),greatest(a,b),ab,bb,coat,lo,hi,days,mutation)
      on conflict(pregnancy_id,ordinal) do nothing;
    select * into strict existing from animal_kingdom.offspring_plans where pregnancy_id=h.id and ordinal=i;
    if (existing.min_days,existing.max_days,existing.lifespan_game_days) is distinct from (lo,hi,days)
      or existing.pigment_mutation is distinct from mutation
      or existing.offspring_id is distinct from child_id or existing.sex is distinct from child_sex
      or existing.pigment_a is distinct from least(a,b) or existing.pigment_b is distinct from greatest(a,b)
      or existing.band_a is distinct from ab or existing.band_b is distinct from bb
      or existing.coat_id is distinct from coat then raise exception 'offspring_plan_mismatch'; end if;
  end loop;
  if (select count(*) from animal_kingdom.offspring_plans where pregnancy_id=h.id)<>h.expected_offspring then
    raise exception 'offspring_plan_count_invalid';
  end if;
  return h.expected_offspring;
end $plan$;
revoke all on function animal_kingdom.plan_pet_offspring(uuid) from public,anon,authenticated,service_role;

create function animal_kingdom.protect_offspring_plan()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $guard$
begin
  if new is distinct from old then raise exception 'offspring_plan_immutable'; end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.protect_offspring_plan() from public,anon,authenticated,service_role;
create trigger protect_offspring_plan before update on animal_kingdom.offspring_plans
for each row execute function animal_kingdom.protect_offspring_plan();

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
  return v_id;
end $start$;
revoke all on function animal_kingdom.start_pet_pregnancy(uuid,uuid) from public,anon,authenticated,service_role;

-- Future settlement must insert the reserved offspring UUID. Ordinary adoptions
-- keep the original Phase 1V calculation. Never expose a death countdown.
create or replace function animal_kingdom.initialize_pet_lifetime()
returns trigger language plpgsql security definer set search_path=pg_catalog as $lifetime$
declare
  v_min integer;
  v_max integer;
  v_days integer;
  v_breed text;
begin
  select o.lifespan_game_days,h.breed_id into v_days,v_breed
    from animal_kingdom.offspring_plans o
    join animal_kingdom.pet_pregnancies h on h.id=o.pregnancy_id
    where o.offspring_id=new.id;
  if found then
    if new.breed_id is distinct from v_breed then raise exception 'offspring_breed_mismatch'; end if;
  else
    if new.breed_id<>'hamster:syrian' then return new; end if;
    select ceil(b.lifespan_min_years*360)::integer,floor(b.lifespan_max_years*360)::integer
      into strict v_min,v_max from public.pet_breeds b where b.id=new.breed_id;
    v_days:=v_min+mod(abs(hashtext(new.id::text)::bigint),v_max-v_min+1)::integer;
  end if;
  insert into animal_kingdom.pet_lifetimes(pet_id,lifespan_game_days) values(new.id,v_days);
  return new;
end $lifetime$;
