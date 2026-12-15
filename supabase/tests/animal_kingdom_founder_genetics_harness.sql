-- Shared rollback-only founder genome contract.
begin;
do $test$
declare
  v record;
  g animal_kingdom.pet_genomes;
begin
  if has_table_privilege('authenticated','animal_kingdom.pet_genomes','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.pet_genomes','INSERT')
    or has_table_privilege('authenticated','animal_kingdom.pet_genomes','UPDATE')
    or has_table_privilege('anon','animal_kingdom.pet_genomes','SELECT')
    or has_function_privilege('authenticated','animal_kingdom.seed_founder_genome(uuid,text)','EXECUTE')
    or has_function_privilege('authenticated','animal_kingdom.genome_coat_v1(integer,integer,boolean,boolean)','EXECUTE') then
    raise exception 'genome_privilege_leak';
  end if;
  if animal_kingdom.genome_coat_v1(1,4,true,false) is distinct from 'golden-banded'
    or animal_kingdom.genome_coat_v1(4,2,false,false) is distinct from 'cream'
    or animal_kingdom.genome_coat_v1(3,4,true,false) is not null
    or animal_kingdom.genome_coat_v1(0,4,false,false) is not null then
    raise exception 'fictional_coat_mapping_invalid';
  end if;
  for v in select a.pet_id,a.variant_id from public.pet_appearances a
    join public.player_pets p on p.id=a.pet_id where p.breed_id='hamster:syrian'
  loop
    select * into strict g from animal_kingdom.pet_genomes where pet_id=v.pet_id;
    if animal_kingdom.genome_coat_v1(g.pigment_a,g.pigment_b,g.band_a,g.band_b) is distinct from v.variant_id
      or g.origin<>'founder' then raise exception 'founder_coat_mismatch'; end if;
    perform animal_kingdom.seed_founder_genome(v.pet_id,v.variant_id);
    if (select to_jsonb(x) from animal_kingdom.pet_genomes x where pet_id=v.pet_id) is distinct from to_jsonb(g) then
      raise exception 'genome_retry_changed';
    end if;
    begin
      update animal_kingdom.pet_genomes set sex=case when g.sex='male' then 'female' else 'male' end where pet_id=v.pet_id;
      raise exception 'genome_mutation_allowed';
    exception when raise_exception then
      if sqlerrm<>'pet_genome_immutable' then raise; end if;
    end;
  end loop;
end $test$;
rollback;
