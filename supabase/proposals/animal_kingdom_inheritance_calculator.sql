-- Undeployed fictional inheritance calculator. No animal creation or approval.
-- Four equally likely gametes per parent, including repeated alleles.
-- Retain unsupported coat outcomes in the denominator; never reroll.
create function animal_kingdom.inheritance_distribution_v1(
  p_a1 integer,p_a2 integer,p_ab1 boolean,p_ab2 boolean,
  p_b1 integer,p_b2 integer,p_bb1 boolean,p_bb2 boolean
)
returns table(coat_id text,outcome_count integer,total_outcomes integer,supported boolean)
language sql immutable strict security invoker set search_path=pg_catalog as $inherit$
  with gametes_a as (
    select pigment,band from (values(p_a1),(p_a2)) p(pigment)
    cross join (values(p_ab1),(p_ab2)) b(band)
  ), gametes_b as (
    select pigment,band from (values(p_b1),(p_b2)) p(pigment)
    cross join (values(p_bb1),(p_bb2)) b(band)
  ), outcomes as (
    select animal_kingdom.genome_coat_v1(a.pigment,b.pigment,a.band,b.band) as coat
    from gametes_a a cross join gametes_b b
    where p_a1 between 1 and 4 and p_a2 between 1 and 4
      and p_b1 between 1 and 4 and p_b2 between 1 and 4
  )
  select coalesce(coat,'unsupported'),count(*)::integer,16,coat is not null
    from outcomes group by coat order by coat nulls last;
$inherit$;
revoke all on function animal_kingdom.inheritance_distribution_v1(integer,integer,boolean,boolean,integer,integer,boolean,boolean) from public,anon,authenticated,service_role;

-- Fictional colour pairs preserve banded artwork compatibility. A recessive
-- change may only become visible in a later generation.
create function animal_kingdom.swap_pigment_v1(p integer)
returns integer language sql immutable strict security invoker set search_path=pg_catalog as $$
  select (array[2,1,4,3])[p];
$$;
revoke all on function animal_kingdom.swap_pigment_v1(integer) from public,anon,authenticated,service_role;

-- 512 equal draw buckets per original outcome. Exactly one bucket for
-- each parental side, plus 510 unchanged. Keep unsupported mass intact.
create function animal_kingdom.inheritance_distribution_v2(
  a1 integer,a2 integer,ab1 boolean,ab2 boolean,
  b1 integer,b2 integer,bb1 boolean,bb2 boolean
)
returns table(coat_id text,outcome_count integer,total_outcomes integer,supported boolean)
language sql immutable strict security invoker set search_path=pg_catalog as $$
  select d.coat_id,sum(d.outcome_count*x.weight)::integer,8192,d.supported
  from (values
    (a1,a2,b1,b2,510),
    (animal_kingdom.swap_pigment_v1(a1),animal_kingdom.swap_pigment_v1(a2),b1,b2,1),
    (a1,a2,animal_kingdom.swap_pigment_v1(b1),animal_kingdom.swap_pigment_v1(b2),1)
  ) x(m1,m2,f1,f2,weight)
  cross join lateral animal_kingdom.inheritance_distribution_v1(
    x.m1,x.m2,ab1,ab2,x.f1,x.f2,bb1,bb2) d
  group by d.coat_id,d.supported order by d.coat_id;
$$;
revoke all on function animal_kingdom.inheritance_distribution_v2(integer,integer,boolean,boolean,integer,integer,boolean,boolean) from public,anon,authenticated,service_role;

-- Private stored-genome adapter. No player access to hidden genetic data.
-- Refuse missing, incompatible or related pairs. Remaining reproduction
-- safeguards still apply; this is a calculation, NEVER an authorization.
create function animal_kingdom.pet_inheritance_distribution(p_a uuid,p_b uuid)
returns table(coat_id text,outcome_count integer,total_outcomes integer,supported boolean)
language sql stable security invoker set search_path=pg_catalog as $inherit$
  select d.* from animal_kingdom.pet_genomes a
  join public.player_pets pa on pa.id=a.pet_id
  join animal_kingdom.pet_genomes b on b.pet_id=p_b
  join public.player_pets pb on pb.id=b.pet_id
  cross join lateral animal_kingdom.inheritance_distribution_v2(
    a.pigment_a,a.pigment_b,a.band_a,a.band_b,
    b.pigment_a,b.pigment_b,b.band_a,b.band_b
  ) d
  where a.pet_id=p_a and p_a<>p_b
    and a.model_version=1 and b.model_version=1
    and a.sex<>b.sex
    and pa.breed_id='hamster:syrian' and pb.breed_id='hamster:syrian'
    and pa.memorialized_at is null and pb.memorialized_at is null
    and animal_kingdom.pet_relatedness(p_a,p_b)='unrelated_in_model';
$inherit$;
revoke all on function animal_kingdom.pet_inheritance_distribution(uuid,uuid) from public,anon,authenticated,service_role;
