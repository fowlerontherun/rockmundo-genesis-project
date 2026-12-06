-- Run only in a disposable database after applying the candidate SQL.
-- Requires two distinct authenticated accounts with active living profiles.
begin;
do $$
declare
  p1 public.profiles;
  p2 public.profiles;
  req uuid := gen_random_uuid();
  adopted public.player_pets;
  retried public.player_pets;
begin
  select * into p1 from public.profiles where is_active and died_at is null and deleted_at is null and user_id is not null
    and (nullif(current_setting('animal_kingdom.test_user_one',true),'') is null or user_id=nullif(current_setting('animal_kingdom.test_user_one',true),'')::uuid) limit 1;
  select * into p2 from public.profiles where is_active and died_at is null and deleted_at is null and user_id <> p1.user_id
    and (nullif(current_setting('animal_kingdom.test_user_two',true),'') is null or user_id=nullif(current_setting('animal_kingdom.test_user_two',true),'')::uuid) limit 1;
  if p1.id is null or p2.id is null then raise exception 'fixture_requires_two_accounts'; end if;
  if (select count(*) from public.pet_breeds) <> 50 then raise exception 'catalog_count'; end if;
  if exists(select 1 from public.pet_breeds where adoption_enabled) then raise exception 'unsafe_default'; end if;
  perform set_config('request.jwt.claim.sub',p1.user_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',p1.user_id,'role','authenticated')::text,true);
  if public.current_active_player_profile_id() is distinct from p1.id then raise exception 'fixture_active_profile_mismatch'; end if;
  set local role authenticated;
  begin
    perform public.adopt_pet(p2.id,'hamster:syrian','Other',req);
    raise exception 'cross_account_adoption_allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.adopt_pet(p1.id,'hamster:syrian','Bowie',req);
    raise exception 'disabled_adoption_allowed';
  exception when raise_exception then
    if sqlerrm <> 'adoption_unavailable' then raise; end if;
  end;
  reset role;
  update public.pet_breeds set adoption_enabled=true where id='hamster:syrian';
  insert into animal_kingdom.adoption_capacity(profile_id,capacity) values(p1.id,1);
  set local role authenticated;
  adopted := public.adopt_pet(p1.id,'hamster:syrian','Bowie',req);
  retried := public.adopt_pet(p1.id,'hamster:syrian','Bowie',req);
  if adopted.id is distinct from retried.id then raise exception 'retry_duplicated_pet'; end if;
  begin
    perform public.adopt_pet(p1.id,'hamster:syrian','Another',req);
    raise exception 'conflicting_request_allowed';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.adopt_pet(p1.id,'hamster:syrian','Another',gen_random_uuid());
    raise exception 'capacity_bypass';
  exception when raise_exception then
    if sqlerrm <> 'pet_capacity_reached' then raise; end if;
  end;
  begin
    update public.player_pets set name='Tampered' where id=adopted.id;
    raise exception 'direct_update_allowed';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',p2.user_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',p2.user_id,'role','authenticated')::text,true);
  if exists(select 1 from public.player_pets where id=adopted.id) then raise exception 'cross_account_read_allowed'; end if;
  reset role;
end $$;
rollback;
