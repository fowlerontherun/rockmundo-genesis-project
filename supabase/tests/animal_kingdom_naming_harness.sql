-- Run after the isolated capacity race and housing tests, with one existing pet.
begin;
do $$
declare
  p uuid := '10000000-0000-0000-0000-000000000001';
  u uuid := '20000000-0000-0000-0000-000000000001';
  other_p uuid := '10000000-0000-0000-0000-000000000002';
  other_u uuid := '20000000-0000-0000-0000-000000000002';
  original public.player_pets;
  renamed public.player_pets;
  retried public.player_pets;
  invalid text;
begin
  select * into strict original from public.player_pets where profile_id=p;
  if original.adoption_name is distinct from original.name then raise exception 'incorrect_name_backfill'; end if;
  if has_function_privilege('anon','public.rename_pet(uuid,uuid,text)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.rename_pet(uuid,uuid,text)','EXECUTE')
    or has_table_privilege('authenticated','public.player_pets','UPDATE') then
    raise exception 'rename_privilege_leak';
  end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  renamed := public.rename_pet(p,original.id,'  Ziggy  ');
  if renamed.name <> 'Ziggy' or renamed.adoption_name is distinct from original.name
    or renamed.id is distinct from original.id then raise exception 'rename_corrupts_adoption'; end if;
  retried := public.adopt_pet(p,original.breed_id,original.name,original.adoption_request_id);
  if retried.id is distinct from original.id or retried.name <> 'Ziggy' then raise exception 'retry_after_rename_failed'; end if;
  begin
    perform public.adopt_pet(p,original.breed_id,'Ziggy',original.adoption_request_id);
    raise exception 'changed_request_accepted';
  exception when invalid_parameter_value then null;
  end;
  foreach invalid in array array['', '   ', repeat('a',41), E'bad\nname', null::text] loop
    begin
      perform public.rename_pet(p,original.id,invalid);
      raise exception 'invalid_name_accepted';
    exception when invalid_parameter_value then null;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  begin
    perform public.rename_pet(other_p,original.id,'Stolen');
    raise exception 'cross_character_rename_allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.rename_pet(p,original.id,'Stolen');
    raise exception 'spoofed_profile_rename_allowed';
  exception when insufficient_privilege then null;
  end;
  reset role;
  if (select count(*) from public.player_pets) <> 1 then raise exception 'duplicate_pet'; end if;
  if (select name from public.player_pets where id=original.id) <> 'Ziggy' then raise exception 'unauthorized_name_change'; end if;
end $$;
rollback;
