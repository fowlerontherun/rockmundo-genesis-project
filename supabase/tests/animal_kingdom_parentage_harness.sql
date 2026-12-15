-- Disposable synthetic pedigree, not an offspring creation path.
begin;
do $test$
declare
  p uuid;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  c uuid:=gen_random_uuid();
  d uuid:=gen_random_uuid();
  e uuid:=gen_random_uuid();
  f uuid:=gen_random_uuid();
  g uuid:=gen_random_uuid();
  h uuid:=gen_random_uuid();
  missing uuid:=gen_random_uuid();
  v uuid;
begin
  if has_table_privilege('authenticated','animal_kingdom.pet_parentage','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.pet_parentage','INSERT')
    or has_table_privilege('authenticated','animal_kingdom.pet_parentage','UPDATE')
    or has_table_privilege('authenticated','animal_kingdom.pet_parentage','DELETE')
    or has_function_privilege('authenticated','animal_kingdom.pet_relatedness(uuid,uuid)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.pet_relatedness(uuid,uuid)','EXECUTE') then raise exception 'parentage_privilege_leak'; end if;
  select id into strict p from public.profiles where is_active and deleted_at is null and died_at is null order by id limit 1;
  foreach v in array array[a,b,c,d,e,f,g,h] loop
    insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
      values(v,p,'hamster:syrian','Pedigree fixture','Pedigree fixture',gen_random_uuid());
    if not exists(select 1 from animal_kingdom.pet_parentage where pet_id=v and generation=0 and parent_a is null and parent_b is null) then
      raise exception 'founder_parentage_missing';
    end if;
  end loop;
  if animal_kingdom.pet_relatedness(a,b)<>'unrelated_in_model'
    or animal_kingdom.pet_relatedness(a,a)<>'same_pet'
    or animal_kingdom.pet_relatedness(a,missing)<>'unknown'
    or animal_kingdom.pet_relatedness(null,a)<>'unknown' then raise exception 'founder_relatedness_invalid'; end if;
  -- Synthetic records only: replace fixture founders to exercise future child
  -- lineage validation before implementing any real reproduction transaction.
  delete from animal_kingdom.pet_parentage where pet_id in (c,d,e,g);
  insert into animal_kingdom.pet_parentage(pet_id,parent_a,parent_b,generation)
    values(c,a,b,1),(d,a,b,1);
  insert into animal_kingdom.pet_parentage(pet_id,parent_a,parent_b,generation)
    values(e,c,f,2);
  if animal_kingdom.pet_relatedness(c,d)<>'related'
    or animal_kingdom.pet_relatedness(a,c)<>'related'
    or animal_kingdom.pet_relatedness(a,e)<>'related'
    or animal_kingdom.pet_relatedness(d,e)<>'related'
    or animal_kingdom.pet_relatedness(e,h)<>'unrelated_in_model'
    or animal_kingdom.pet_relatedness(h,e)<>'unrelated_in_model' then raise exception 'pedigree_relatedness_invalid'; end if;
  begin
    insert into animal_kingdom.pet_parentage(pet_id,parent_a,parent_b,generation) values(g,c,f,1);
    raise exception 'bad_generation_allowed';
  exception when raise_exception then
    if sqlerrm<>'parentage_generation_invalid' then raise; end if;
  end;
  begin
    insert into animal_kingdom.pet_parentage(pet_id,parent_a,parent_b,generation) values(g,c,missing,2);
    raise exception 'missing_parent_allowed';
  exception when raise_exception then
    if sqlerrm<>'parentage_parent_missing' then raise; end if;
  end;
  begin
    update animal_kingdom.pet_parentage set parent_a=h where pet_id=c;
    raise exception 'parentage_mutation_allowed';
  exception when raise_exception then
    if sqlerrm<>'pet_parentage_immutable' then raise; end if;
  end;
  -- Deleting an ancestor must not block erasure or silently allow breeding.
  delete from public.player_pets where id=a;
  if exists(select 1 from animal_kingdom.pet_parentage where pet_id=a)
    or animal_kingdom.pet_relatedness(e,h)<>'unknown'
    or animal_kingdom.pet_relatedness(c,d)<>'related' then raise exception 'deleted_ancestor_not_fail_closed'; end if;
end $test$;
rollback;
