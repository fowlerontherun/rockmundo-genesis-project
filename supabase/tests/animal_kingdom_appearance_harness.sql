-- Rollback-only shared appearance contract. Existing rows may be empty (full schema).
begin;
do $test$
declare
  v_pet public.player_pets;
  v_variant text;
begin
  if has_table_privilege('anon','public.pet_appearances','SELECT')
    or has_table_privilege('authenticated','public.pet_appearances','INSERT')
    or has_table_privilege('authenticated','public.pet_appearances','UPDATE')
    or has_table_privilege('authenticated','public.pet_appearances','DELETE')
    or has_function_privilege('authenticated','animal_kingdom.syrian_appearance_v1(uuid)','EXECUTE') then
    raise exception 'appearance_privilege_leak';
  end if;
  if (select count(distinct animal_kingdom.syrian_appearance_v1(md5(i::text)::uuid))
      from generate_series(1,1000) i)<>6 then raise exception 'appearance_distribution_incomplete'; end if;
  for v_pet in select * from public.player_pets where breed_id='hamster:syrian' loop
    select variant_id into strict v_variant from public.pet_appearances where pet_id=v_pet.id;
    if v_variant is distinct from animal_kingdom.syrian_appearance_v1(v_pet.id) then
      raise exception 'appearance_backfill_mismatch';
    end if;
    begin
      update public.pet_appearances set variant_id=case when v_variant='golden' then 'cream' else 'golden' end where pet_id=v_pet.id;
      raise exception 'appearance_mutation_allowed';
    exception when raise_exception then
      if sqlerrm<>'pet_appearance_immutable' then raise; end if;
    end;
  end loop;
end $test$;
rollback;
