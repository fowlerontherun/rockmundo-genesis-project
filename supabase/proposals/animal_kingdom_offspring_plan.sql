-- Undeployed fictional offspring planning; no animal rows or birth transaction.
-- Stable per pregnancy and ordinal, independent random streams for each locus.
create table animal_kingdom.offspring_plans (
  pregnancy_id uuid not null references animal_kingdom.pet_pregnancies(id) on delete cascade,
  ordinal integer not null check(ordinal between 1 and 32),
  offspring_id uuid not null unique,
  model_version integer not null default 1 check(model_version=1),
  sex text not null check(sex in ('female','male')),
  pigment_a integer not null check(pigment_a between 1 and 4),
  pigment_b integer not null check(pigment_b between pigment_a and 4),
  band_a boolean not null,
  band_b boolean not null,
  coat_id text not null check(coat_id in ('golden','cream','cinnamon','black','golden-banded','cream-banded')),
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
  child_id uuid;
  child_sex text;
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
  for i in 1..h.expected_offspring loop
    a:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'maternal-pigment'),2)=0 then m.pigment_a else m.pigment_b end;
    b:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'paternal-pigment'),2)=0 then f.pigment_a else f.pigment_b end;
    ab:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'maternal-band'),2)=0 then m.band_a else m.band_b end;
    bb:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'paternal-band'),2)=0 then f.band_a else f.band_b end;
    coat:=animal_kingdom.genome_coat_v1(a,b,ab,bb);
    if coat is null then raise exception 'offspring_coat_unsupported'; end if;
    child_id:=md5('rockmundo:offspring-id:v1:'||h.id::text||':'||i::text)::uuid;
    child_sex:=case when mod(animal_kingdom.offspring_draw_v1(h.id,i,'sex'),2)=0 then 'female' else 'male' end;
    insert into animal_kingdom.offspring_plans(pregnancy_id,ordinal,offspring_id,sex,pigment_a,pigment_b,band_a,band_b,coat_id)
      values(h.id,i,child_id,child_sex,least(a,b),greatest(a,b),ab,bb,coat)
      on conflict(pregnancy_id,ordinal) do nothing;
    select * into strict existing from animal_kingdom.offspring_plans where pregnancy_id=h.id and ordinal=i;
    if existing.offspring_id is distinct from child_id or existing.sex is distinct from child_sex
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
