-- Undeployed fictional founder genetics, not a biological inheritance model.
-- Preserve assigned coat and personality. No breeding, sex-based housing,
-- offspring, payments or client write paths. Only the Syrian pilot has records.
create table animal_kingdom.pet_genomes (
  pet_id uuid primary key references public.player_pets(id) on delete cascade,
  model_version integer not null default 1 check(model_version=1),
  sex text not null check(sex in ('female','male')),
  pigment_a integer not null check(pigment_a between 1 and 4),
  pigment_b integer not null check(pigment_b between 1 and 4),
  band_a boolean not null,
  band_b boolean not null,
  origin text not null default 'founder' check(origin='founder'),
  check(pigment_a<=pigment_b)
);
alter table animal_kingdom.pet_genomes enable row level security;
revoke all on animal_kingdom.pet_genomes from public,anon,authenticated,service_role;

-- Abstract game loci, not real hamster genetics. Dominance order:
-- 1 golden, 2 cream, 3 cinnamon, 4 black; banded is dominant.
-- Version 1 catalogue has banded art only for golden and cream.
create function animal_kingdom.genome_coat_v1(p_a integer,p_b integer,p_band_a boolean,p_band_b boolean)
returns text language sql immutable strict security invoker set search_path=pg_catalog as $coat$
  select case when p_a not between 1 and 4 or p_b not between 1 and 4 then null
    when (p_band_a or p_band_b) and least(p_a,p_b)>2 then null
    else (array['golden','cream','cinnamon','black'])[least(p_a,p_b)]
      || case when p_band_a or p_band_b then '-banded' else '' end end;
$coat$;
revoke all on function animal_kingdom.genome_coat_v1(integer,integer,boolean,boolean) from public,anon,authenticated,service_role;

create function animal_kingdom.seed_founder_genome(p_pet_id uuid,p_variant text)
returns void language plpgsql security invoker set search_path=pg_catalog as $seed$
declare
  v_pigment integer;
  v_other integer;
  v_banded boolean;
  v_bucket bigint;
begin
  v_pigment:=case p_variant when 'golden' then 1 when 'golden-banded' then 1
    when 'cream' then 2 when 'cream-banded' then 2 when 'cinnamon' then 3 when 'black' then 4 end;
  if v_pigment is null then raise exception 'unsupported_founder_coat'; end if;
  v_banded:=p_variant in ('golden-banded','cream-banded');
  v_bucket:=('x'||substr(md5('rockmundo:genome:v1:pigment:'||p_pet_id::text),1,8))::bit(32)::bigint;
  v_other:=v_pigment+mod(v_bucket,5-v_pigment)::integer;
  insert into animal_kingdom.pet_genomes(pet_id,sex,pigment_a,pigment_b,band_a,band_b)
    values(p_pet_id,case when mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||p_pet_id::text),1,8))::bit(32)::bigint,2)=0 then 'female' else 'male' end,
      v_pigment,v_other,v_banded,false)
    on conflict(pet_id) do nothing;
end $seed$;
revoke all on function animal_kingdom.seed_founder_genome(uuid,text) from public,anon,authenticated,service_role;

-- Seed only after the canonical appearance row exists (no trigger ordering dependency).
create function animal_kingdom.initialize_founder_genome()
returns trigger language plpgsql security definer set search_path=pg_catalog as $seed$
begin
  if exists(select 1 from public.player_pets where id=new.pet_id and breed_id='hamster:syrian') then
    perform animal_kingdom.seed_founder_genome(new.pet_id,new.variant_id);
  end if;
  return new;
end $seed$;
revoke all on function animal_kingdom.initialize_founder_genome() from public,anon,authenticated,service_role;
create trigger initialize_founder_genome after insert on public.pet_appearances
for each row execute function animal_kingdom.initialize_founder_genome();

do $backfill$
declare v record;
begin
  for v in select a.pet_id,a.variant_id from public.pet_appearances a
    join public.player_pets p on p.id=a.pet_id where p.breed_id='hamster:syrian'
  loop perform animal_kingdom.seed_founder_genome(v.pet_id,v.variant_id); end loop;
end $backfill$;

create function animal_kingdom.protect_pet_genome()
returns trigger language plpgsql set search_path=pg_catalog as $guard$
begin
  if new is distinct from old then raise exception 'pet_genome_immutable'; end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.protect_pet_genome() from public,anon,authenticated,service_role;
create trigger protect_pet_genome before update on animal_kingdom.pet_genomes
for each row execute function animal_kingdom.protect_pet_genome();
