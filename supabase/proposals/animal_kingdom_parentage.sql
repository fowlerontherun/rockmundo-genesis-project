-- Undeployed lineage foundation. No breeding or offspring creation API.
-- All existing pets are model founders, not verified biological pedigrees.
-- Parent UUIDs are intentionally not foreign keys: account/pet deletion must
-- not be blocked. Missing ancestor records cause a fail-closed review result.
create table animal_kingdom.pet_parentage (
  pet_id uuid primary key references animal_kingdom.pet_genomes(pet_id) on delete cascade,
  parent_a uuid,
  parent_b uuid,
  generation integer not null default 0 check(generation between 0 and 32),
  check((generation=0 and parent_a is null and parent_b is null)
    or (generation>0 and parent_a is not null and parent_b is not null
      and parent_a<>parent_b and parent_a<>pet_id and parent_b<>pet_id))
);
alter table animal_kingdom.pet_parentage enable row level security;
revoke all on animal_kingdom.pet_parentage from public,anon,authenticated,service_role;
create index pet_parentage_a_idx on animal_kingdom.pet_parentage(parent_a) where parent_a is not null;
create index pet_parentage_b_idx on animal_kingdom.pet_parentage(parent_b) where parent_b is not null;

create function animal_kingdom.validate_pet_parentage()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $lineage$
declare
  a animal_kingdom.pet_parentage;
  b animal_kingdom.pet_parentage;
begin
  if tg_op='UPDATE' then
    if new is distinct from old then raise exception 'pet_parentage_immutable'; end if;
    return new;
  end if;
  if new.generation=0 then return new; end if;
  -- Both parents must already exist. Strict generation increase prohibits cycles.
  select * into a from animal_kingdom.pet_parentage where pet_id=new.parent_a for share;
  if not found then raise exception 'parentage_parent_missing'; end if;
  select * into b from animal_kingdom.pet_parentage where pet_id=new.parent_b for share;
  if not found then raise exception 'parentage_parent_missing'; end if;
  if new.generation<>greatest(a.generation,b.generation)+1 then
    raise exception 'parentage_generation_invalid';
  end if;
  return new;
end $lineage$;
revoke all on function animal_kingdom.validate_pet_parentage() from public,anon,authenticated,service_role;
create trigger validate_pet_parentage before insert or update on animal_kingdom.pet_parentage
for each row execute function animal_kingdom.validate_pet_parentage();

create function animal_kingdom.initialize_founder_parentage()
returns trigger language plpgsql security definer set search_path=pg_catalog as $lineage$
begin
  if new.origin='founder' then
    insert into animal_kingdom.pet_parentage(pet_id) values(new.pet_id) on conflict(pet_id) do nothing;
  end if;
  return new;
end $lineage$;
revoke all on function animal_kingdom.initialize_founder_parentage() from public,anon,authenticated,service_role;
create trigger initialize_founder_parentage after insert on animal_kingdom.pet_genomes
for each row execute function animal_kingdom.initialize_founder_parentage();
insert into animal_kingdom.pet_parentage(pet_id)
select pet_id from animal_kingdom.pet_genomes where origin='founder' on conflict(pet_id) do nothing;

-- Internal only. Ancestry includes the animal itself. UNION deduplicates
-- repeated ancestor paths; missing links are retained and detected.
-- A shared ancestor at ANY tracked depth is grounds for rejection.
-- "unrelated_in_model" is not breeding eligibility or a biological guarantee.
create function animal_kingdom.pet_relatedness(p_a uuid,p_b uuid)
returns text language sql stable security invoker set search_path=pg_catalog as $related$
  with recursive ancestors(side,pet_id) as (
    select * from (values (1,p_a),(2,p_b)) s(side,pet_id)
    union
    select a.side,p.parent_id from ancestors a
    join animal_kingdom.pet_parentage l on l.pet_id=a.pet_id
    cross join lateral (values(l.parent_a),(l.parent_b)) p(parent_id)
    where p.parent_id is not null
  )
  select case
    when p_a is null or p_b is null then 'unknown'
    when p_a=p_b then 'same_pet'
    when exists(select 1 from ancestors x join ancestors y on x.pet_id=y.pet_id where x.side=1 and y.side=2) then 'related'
    when exists(select 1 from ancestors a left join animal_kingdom.pet_parentage l on l.pet_id=a.pet_id where l.pet_id is null) then 'unknown'
    else 'unrelated_in_model' end;
$related$;
revoke all on function animal_kingdom.pet_relatedness(uuid,uuid) from public,anon,authenticated,service_role;
