-- Disposable regression checks for exact 16-outcome fictional inheritance.
begin;
do $test$
declare
  p uuid;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  v record;
  ga animal_kingdom.pet_genomes;
  gb animal_kingdom.pet_genomes;
  n integer;
begin
  if has_function_privilege('authenticated','animal_kingdom.pet_inheritance_distribution(uuid,uuid)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.pet_inheritance_distribution(uuid,uuid)','EXECUTE')
    or has_function_privilege('authenticated','animal_kingdom.inheritance_distribution_v1(integer,integer,boolean,boolean,integer,integer,boolean,boolean)','EXECUTE') then
    raise exception 'inheritance_privilege_leak';
  end if;
  -- Golden/cream heterozygotes: 12 golden, 4 cream, no banding.
  if (select outcome_count from animal_kingdom.inheritance_distribution_v1(1,2,false,false,1,2,false,false) where coat_id='golden') is distinct from 12
    or (select outcome_count from animal_kingdom.inheritance_distribution_v1(1,2,false,false,1,2,false,false) where coat_id='cream') is distinct from 4 then
    raise exception 'pigment_inheritance_invalid';
  end if;
  -- Two pure cream parents can produce a golden pup by either mutation.
  if (select outcome_count from animal_kingdom.inheritance_distribution_v2(2,2,false,false,2,2,false,false)
        where coat_id='golden') is distinct from 32
    or (select outcome_count from animal_kingdom.inheritance_distribution_v2(2,2,false,false,2,2,false,false)
        where coat_id='cream') is distinct from 8160
    or (select outcome_count from animal_kingdom.inheritance_distribution_v2(1,4,true,false,1,4,true,false)
        where not supported) is distinct from 1536
    or has_function_privilege('authenticated','animal_kingdom.inheritance_distribution_v2(integer,integer,boolean,boolean,integer,integer,boolean,boolean)','EXECUTE')
    then raise exception 'mutation_distribution_invalid'; end if;
  -- Two heterozygous banded golden parents carrying black: three of 16
  -- offspring combinations are black-banded, which has no current artwork.
  if (select outcome_count from animal_kingdom.inheritance_distribution_v1(1,4,true,false,1,4,true,false) where coat_id='unsupported' and not supported) is distinct from 3
    or (select outcome_count from animal_kingdom.inheritance_distribution_v1(1,4,true,false,1,4,true,false) where coat_id='black') is distinct from 1 then
    raise exception 'unsupported_outcome_lost';
  end if;
  if exists(select 1 from animal_kingdom.inheritance_distribution_v1(0,2,false,false,1,2,false,false)) then raise exception 'invalid_gene_accepted'; end if;
  -- Exhaust all 40 valid locus-pair states per parent (including states
  -- with no supported appearance); probability mass must never disappear.
  for v in select x.a1,x.a2,x.b1,x.b2,k.a1band,k.a2band,k.b1band,k.b2band
    from (select a1,a2,b1,b2 from generate_series(1,4) a1 cross join generate_series(1,4) a2
      cross join generate_series(1,4) b1 cross join generate_series(1,4) b2 where a1<=a2 and b1<=b2) x
    cross join (select a1band,a2band,b1band,b2band from unnest(array[false,true]) a1band
      cross join unnest(array[false,true]) a2band cross join unnest(array[false,true]) b1band cross join unnest(array[false,true]) b2band) k
  loop
    select sum(outcome_count) into n from animal_kingdom.inheritance_distribution_v1(v.a1,v.a2,v.a1band,v.a2band,v.b1,v.b2,v.b1band,v.b2band);
    if n is distinct from 16 then raise exception 'inheritance_mass_invalid'; end if;
    if exists(
      select * from animal_kingdom.inheritance_distribution_v1(v.a1,v.a2,v.a1band,v.a2band,v.b1,v.b2,v.b1band,v.b2band)
      except
      select * from animal_kingdom.inheritance_distribution_v1(v.b1,v.b2,v.b1band,v.b2band,v.a1,v.a2,v.a1band,v.a2band)
    ) then raise exception 'inheritance_order_invalid'; end if;
  end loop;
  select id into strict p from public.profiles where is_active and deleted_at is null and died_at is null order by id limit 1;
  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(a,p,'hamster:syrian','Inheritance A','Inheritance A',gen_random_uuid()),
          (b,p,'hamster:syrian','Inheritance B','Inheritance B',gen_random_uuid());
  select * into strict ga from animal_kingdom.pet_genomes where pet_id=a;
  select * into strict gb from animal_kingdom.pet_genomes where pet_id=b;
  select sum(outcome_count) into n from animal_kingdom.pet_inheritance_distribution(a,b);
  if ga.sex=gb.sex then
    if n is not null then raise exception 'same_sex_distribution_allowed'; end if;
  elsif n is distinct from 8192 then raise exception 'stored_genome_distribution_invalid'; end if;
  if exists(select 1 from animal_kingdom.pet_inheritance_distribution(a,a))
    or exists(select 1 from animal_kingdom.pet_inheritance_distribution(a,gen_random_uuid())) then raise exception 'invalid_pet_pair_allowed'; end if;
  delete from animal_kingdom.pet_parentage where pet_id=b;
  if exists(select 1 from animal_kingdom.pet_inheritance_distribution(a,b)) then raise exception 'unknown_ancestry_distribution_allowed'; end if;
end $test$;
rollback;
