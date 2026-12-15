-- Disposable only. Execute private invoker helpers as test administrator,
-- with explicit JWT identities. Clients never receive EXECUTE grants.
begin;
do $test$
declare
  p uuid;
  q uuid;
  u uuid;
  w uuid;
  a uuid:=gen_random_uuid();
  b uuid:=gen_random_uuid();
  req uuid:=gen_random_uuid();
  invite uuid;
  second uuid;
  third uuid;
  v_count integer;
begin
  if has_table_privilege('authenticated','animal_kingdom.breeding_invitations','SELECT')
    or has_table_privilege('authenticated','animal_kingdom.breeding_invitations','INSERT')
    or has_table_privilege('authenticated','animal_kingdom.breeding_invitations','UPDATE')
    or has_function_privilege('authenticated','animal_kingdom.create_breeding_invitation(uuid,uuid,uuid,uuid,uuid)','EXECUTE')
    or has_function_privilege('authenticated','animal_kingdom.respond_breeding_invitation(uuid,uuid,text)','EXECUTE')
    or has_function_privilege('anon','animal_kingdom.respond_breeding_invitation(uuid,uuid,text)','EXECUTE') then raise exception 'invitation_privilege_leak'; end if;
  select id,user_id into strict p,u from public.profiles where is_active and died_at is null and deleted_at is null order by id limit 1;
  select id,user_id into strict q,w from public.profiles where is_active and died_at is null and deleted_at is null and user_id<>u order by id limit 1;
  -- Opposite stored sex, selected only for deterministic rollback fixtures.
  while mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||a::text),1,8))::bit(32)::bigint,2)
    =mod(('x'||substr(md5('rockmundo:genome:v1:sex:'||b::text),1,8))::bit(32)::bigint,2)
  loop b:=gen_random_uuid(); end loop;
  insert into public.player_pets(id,profile_id,breed_id,name,adoption_name,adoption_request_id)
    values(a,p,'hamster:syrian','Consent A','Consent A',gen_random_uuid()),
          (b,q,'hamster:syrian','Consent B','Consent B',gen_random_uuid());
  select count(*) into v_count from public.player_pets;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  begin
    perform animal_kingdom.create_breeding_invitation(p,q,a,b,req);
    raise exception 'disabled_invite_allowed';
  exception when raise_exception then
    if sqlerrm<>'breeding_invitations_disabled' then raise; end if;
  end;
  update animal_kingdom.breeding_invitation_control set enabled=true where singleton;
  if exists(select 1 from animal_kingdom.discover_breeders(p,a,null,20)) then raise exception 'non_opted_discovery_visible'; end if;
  perform animal_kingdom.set_breeder_opt_in(p,a,true);
  begin
    perform animal_kingdom.set_breeder_opt_in(p,b,true);
    raise exception 'foreign_opt_in_allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform animal_kingdom.create_breeding_invitation(p,q,a,b,req);
    raise exception 'unsolicited_invite_allowed';
  exception when raise_exception then
    if sqlerrm<>'breeder_pair_not_opted_in' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  perform animal_kingdom.set_breeder_opt_in(q,b,true);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  if not exists(select 1 from animal_kingdom.discover_breeders(p,a,null,20) d where d.pet_id=b)
    or exists(select 1 from animal_kingdom.discover_breeders(p,a,b,20) d where d.pet_id=b) then raise exception 'discovery_cursor_invalid'; end if;
  invite:=animal_kingdom.create_breeding_invitation(p,q,a,b,req);
  if animal_kingdom.create_breeding_invitation(p,q,a,b,req) is distinct from invite then raise exception 'invite_retry_changed'; end if;
  begin
    perform animal_kingdom.create_breeding_invitation(p,q,a,b,gen_random_uuid());
    raise exception 'duplicate_invite_allowed';
  exception when raise_exception then
    if sqlerrm<>'invitation_already_open' then raise; end if;
  end;
  begin
    perform animal_kingdom.respond_breeding_invitation(p,invite,'accept');
    raise exception 'sender_self_accept_allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform animal_kingdom.respond_breeding_invitation(q,invite,'accept');
    raise exception 'recipient_impersonation_allowed';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  if animal_kingdom.respond_breeding_invitation(q,invite,'accept')<>'accepted'
    or animal_kingdom.respond_breeding_invitation(q,invite,'accept')<>'accepted' then raise exception 'accept_retry_invalid'; end if;
  if not animal_kingdom.breeding_pair_blockers(a,b) @> array['breeding_release_locked','offspring_capacity_not_implemented']
    or (select count(*) from public.player_pets)<>v_count then raise exception 'consent_created_offspring'; end if;
  update animal_kingdom.breeding_invitation_control set enabled=false where singleton;
  if animal_kingdom.respond_breeding_invitation(q,invite,'withdraw')<>'withdrawn' then raise exception 'withdrawal_blocked_by_switch'; end if;
  update animal_kingdom.breeding_invitation_control set enabled=true where singleton;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  second:=animal_kingdom.create_breeding_invitation(p,q,a,b,gen_random_uuid());
  update animal_kingdom.breeding_invitations set created_at=now()-interval '73 hours',expires_at=now()-interval '1 hour' where id=second;
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  if animal_kingdom.respond_breeding_invitation(q,second,'accept')<>'expired' then raise exception 'expired_consent_accepted'; end if;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  third:=animal_kingdom.create_breeding_invitation(p,q,a,b,gen_random_uuid());
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  if animal_kingdom.respond_breeding_invitation(q,third,'accept')<>'accepted' then raise exception 'third_accept_failed'; end if;
  update animal_kingdom.breeding_invitation_control set enabled=false where singleton;
  if animal_kingdom.set_breeder_opt_in(q,b,false) is distinct from false then raise exception 'opt_out_result_invalid'; end if;
  if not exists(select 1 from animal_kingdom.breeding_invitations where id=third and state='withdrawn') then raise exception 'opt_out_failed'; end if;
  update animal_kingdom.breeding_invitation_control set enabled=true where singleton;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  if exists(select 1 from animal_kingdom.discover_breeders(p,a,null,20) d where d.pet_id=b) then raise exception 'opted_out_pet_visible'; end if;
  -- The second fixture invitation was backdated beyond 24 hours.
  -- First + third + fourth count toward the daily sender cap.
  perform set_config('request.jwt.claim.sub',w::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',w,'role','authenticated')::text,true);
  perform animal_kingdom.set_breeder_opt_in(q,b,true);
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  third:=animal_kingdom.create_breeding_invitation(p,q,a,b,gen_random_uuid());
  perform animal_kingdom.respond_breeding_invitation(p,third,'withdraw');
  begin
    perform animal_kingdom.create_breeding_invitation(p,q,a,b,gen_random_uuid());
    raise exception 'daily_invitation_cap_bypassed';
  exception when raise_exception then
    if sqlerrm<>'breeder_invitation_limit' then raise; end if;
  end;
  if has_function_privilege('authenticated','animal_kingdom.discover_breeders(uuid,uuid,uuid,integer)','execute')
    or has_function_privilege('authenticated','animal_kingdom.set_breeder_opt_in(uuid,uuid,boolean)','execute')
    or has_table_privilege('authenticated','animal_kingdom.breeder_opt_ins','SELECT') then raise exception 'discovery_privilege_leak'; end if;
  if (select count(*) from public.player_pets)<>v_count then raise exception 'unexpected_pet_creation'; end if;
end $test$;
rollback;
