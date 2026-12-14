-- Isolated fixture only. All changes roll back.
begin;
do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  u uuid := '20000000-0000-0000-0000-000000000001';
  other_p uuid := '10000000-0000-0000-0000-000000000002';
  other_u uuid := '20000000-0000-0000-0000-000000000002';
  home uuid := '43000000-0000-0000-0000-000000000002';
  v_pet uuid;
  stats record;
begin
  select id into strict v_pet from public.player_pets where profile_id=p;
  update public.player_pets set adopted_at=now()-interval '100 days' where id=v_pet;
  if has_function_privilege('anon','public.perform_pet_basic_care(uuid,uuid,text)','EXECUTE')
    or has_function_privilege('anon','public.get_pet_welfare(uuid)','EXECUTE')
    or has_table_privilege('authenticated','public.player_pets','UPDATE') then raise exception 'welfare_privilege_leak'; end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  select * into strict stats from public.get_pet_welfare(p);
  if stats.nutrition<>60 or stats.happiness<>50 or stats.bond<>0 then raise exception 'offline_floor_failed'; end if;
  begin
    perform public.perform_pet_basic_care(p,v_pet,'feed');
    raise exception 'care_without_home_allowed';
  exception when raise_exception then
    if sqlerrm<>'pet_care_requires_home' then raise; end if;
  end;
  reset role;
  insert into animal_kingdom.housing_approvals(profile_id,property_id) values(p,home);
  set local role authenticated;
  if not public.perform_pet_basic_care(p,v_pet,'feed') or not public.perform_pet_basic_care(p,v_pet,'play') then raise exception 'basic_care_failed'; end if;
  if public.perform_pet_basic_care(p,v_pet,'feed') or public.perform_pet_basic_care(p,v_pet,'play') then raise exception 'cooldown_failed'; end if;
  select * into strict stats from public.get_pet_welfare(p);
  if stats.nutrition<>100 or stats.happiness<>100 or stats.bond<>2 or stats.feed_ready or stats.play_ready then raise exception 'wrong_welfare_scores'; end if;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  if exists(select 1 from public.get_pet_welfare(p)) then raise exception 'foreign_welfare_read'; end if;
  begin
    perform public.perform_pet_basic_care(other_p,v_pet,'play');
    raise exception 'foreign_pet_care_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  update public.player_pets set bond=99,last_played_at=now()-interval '5 hours' where id=v_pet;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  if not public.perform_pet_basic_care(p,v_pet,'play') then raise exception 'play_cooldown_not_reset'; end if;
  select * into strict stats from public.get_pet_welfare(p);
  if stats.bond<>100 then raise exception 'bond_cap_failed'; end if;
  reset role;
  insert into animal_kingdom.emergency_boarding(pet_id) values(v_pet);
  set local role authenticated;
  begin
    perform public.perform_pet_basic_care(p,v_pet,'play');
    raise exception 'care_while_boarded_allowed';
  exception when raise_exception then
    if sqlerrm<>'pet_care_requires_home' then raise; end if;
  end;
  reset role;
end $$;
rollback;
