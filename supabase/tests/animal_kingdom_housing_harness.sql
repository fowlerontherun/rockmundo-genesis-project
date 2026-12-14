-- Isolated PostgreSQL fixture only, after Phase 1B + 1F.
begin;
do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000002';
  u uuid := '20000000-0000-0000-0000-000000000002';
  req uuid := gen_random_uuid();
  pet public.player_pets;
begin
  if has_table_privilege('authenticated','animal_kingdom.housing_approvals','INSERT')
    or has_function_privilege('authenticated','animal_kingdom.has_approved_housing(uuid)','EXECUTE') then
    raise exception 'housing_gate_privilege_leak';
  end if;
  if animal_kingdom.has_approved_housing(p) then raise exception 'implicit_housing_approval'; end if;
  insert into animal_kingdom.adoption_capacity values(p,1);
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,'43000000-0000-0000-0000-000000000002');
  if animal_kingdom.has_approved_housing(p) then raise exception 'cross_character_home'; end if;
  update animal_kingdom.housing_approvals set property_id='43000000-0000-0000-0000-000000000001' where profile_id=p;
  if not animal_kingdom.has_approved_housing(p) then raise exception 'valid_home_rejected'; end if;
  update public.player_properties set is_rented_out=true where id='43000000-0000-0000-0000-000000000001';
  if animal_kingdom.has_approved_housing(p) then raise exception 'rented_out_home_allowed'; end if;
  update public.player_properties set is_rented_out=false,is_primary=false where id='43000000-0000-0000-0000-000000000001';
  if animal_kingdom.has_approved_housing(p) then raise exception 'non_primary_home_allowed'; end if;
  update public.player_properties set is_primary=true,country='France' where id='43000000-0000-0000-0000-000000000001';
  if animal_kingdom.has_approved_housing(p) then raise exception 'foreign_home_allowed'; end if;
  update public.player_properties set country='UK' where id='43000000-0000-0000-0000-000000000001';
  update public.housing_types set is_active=false;
  if animal_kingdom.has_approved_housing(p) then raise exception 'inactive_type_allowed'; end if;
  update public.housing_types set is_active=true;
  update animal_kingdom.housing_approvals set property_id=null,rental_id='45000000-0000-0000-0000-000000000001' where profile_id=p;
  if not animal_kingdom.has_approved_housing(p) then raise exception 'valid_rental_rejected'; end if;
  update public.player_rentals set ended_at=now();
  if animal_kingdom.has_approved_housing(p) then raise exception 'expired_rental_allowed'; end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  begin
    perform public.adopt_pet(p,'hamster:syrian','Bowie',req);
    raise exception 'adoption_without_housing_allowed';
  exception when raise_exception then
    if sqlerrm <> 'pet_housing_not_approved' then raise; end if;
  end;
  reset role;
  update public.player_rentals set ended_at=null;
  set local role authenticated;
  pet := public.adopt_pet(p,'hamster:syrian','Bowie',req);
  if pet.profile_id is distinct from p then raise exception 'wrong_owner'; end if;
  reset role;
  delete from public.player_rentals;
  if animal_kingdom.has_approved_housing(p) then raise exception 'deleted_rental_allowed'; end if;
  if exists(select 1 from animal_kingdom.housing_approvals where profile_id=p) then raise exception 'stale_approval'; end if;
end $$;
rollback;
