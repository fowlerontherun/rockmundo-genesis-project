-- Disposable diagnostics only; no real reproduction.
begin;
do $test$
declare
  p uuid;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  v text[];
begin
  if has_table_privilege('authenticated','animal_kingdom.breeding_rules','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.breeding_rules','UPDATE')
    or has_function_privilege('authenticated','animal_kingdom.breeding_pair_blockers(uuid,uuid)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.breeding_pair_blockers(uuid,uuid)','EXECUTE') then raise exception 'breeding_privilege_leak'; end if;
  if (select count(*) from animal_kingdom.breeding_rules)<>50
    or (select count(*) from animal_kingdom.breeding_rules where minimum_age_days is not null)<>1 then raise exception 'breeding_rules_invalid'; end if;
  select id into strict p from public.profiles where is_active and deleted_at is null and died_at is null order by id limit 1;
  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(a,p,'hamster:syrian','Eligibility A','Eligibility A',gen_random_uuid()),
          (b,p,'hamster:syrian','Eligibility B','Eligibility B',gen_random_uuid());
  v:=animal_kingdom.breeding_pair_blockers(a,b);
  if not v @> array['breeding_release_locked','owner_consent_not_implemented','offspring_capacity_not_implemented','recovery_history_not_implemented','breeding_housing_review_required','age_outside_window','recent_feeding_required','recent_wellness_check_required'] then raise exception 'breeding_blockers_missing: %',v; end if;
  if not animal_kingdom.breeding_pair_blockers(a,a) @> array['same_pet','breeding_release_locked']
    or not animal_kingdom.breeding_pair_blockers(a,null) @> array['pet_missing','breeding_release_locked'] then raise exception 'invalid_pair_not_blocked'; end if;
  update public.player_pets set last_fed_at=now(),last_wellness_check_at=now() where id in(a,b);
  v:=animal_kingdom.breeding_pair_blockers(a,b);
  if v && array['recent_feeding_required','recent_wellness_check_required']
    or not v @> array['breeding_release_locked','owner_consent_not_implemented','offspring_capacity_not_implemented'] then raise exception 'care_incorrectly_authorizes_breeding'; end if;
  delete from animal_kingdom.pet_parentage where pet_id=b;
  if not animal_kingdom.breeding_pair_blockers(a,b) @> array['ancestry_unknown','breeding_release_locked'] then raise exception 'unknown_ancestry_not_blocked'; end if;
end $test$;
rollback;
