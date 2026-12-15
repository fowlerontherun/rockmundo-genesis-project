-- Shared rollback-only personality verification.
begin;
do $test$
declare
  v_pet public.player_pets;
  v_trait text;
begin
  if has_table_privilege('anon','public.pet_personalities','SELECT')
    or has_table_privilege('authenticated','public.pet_personalities','INSERT')
    or has_table_privilege('authenticated','public.pet_personalities','UPDATE')
    or has_table_privilege('authenticated','public.pet_personalities','DELETE')
    or has_function_privilege('authenticated','animal_kingdom.syrian_personality_v1(uuid)','EXECUTE') then
    raise exception 'personality_privilege_leak';
  end if;
  if (select count(distinct animal_kingdom.syrian_personality_v1(md5(i::text)::uuid))
      from generate_series(1,1000) i)<>7 then raise exception 'personality_distribution_incomplete'; end if;
  for v_pet in select * from public.player_pets where breed_id='hamster:syrian' loop
    select trait into strict v_trait from public.pet_personalities where pet_id=v_pet.id;
    if v_trait is distinct from animal_kingdom.syrian_personality_v1(v_pet.id) then raise exception 'personality_backfill_mismatch'; end if;
    begin
      update public.pet_personalities set trait=case when v_trait='calm' then 'curious' else 'calm' end where pet_id=v_pet.id;
      raise exception 'personality_mutation_allowed';
    exception when raise_exception then
      if sqlerrm<>'pet_personality_immutable' then raise; end if;
    end;
  end loop;
end $test$;
rollback;
