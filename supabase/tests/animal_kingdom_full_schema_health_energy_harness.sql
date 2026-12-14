begin;
do $health$
declare
  p uuid;
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  other_u uuid := 'a1100000-0000-4000-8000-000000000002';
  v_pet uuid;
  stats record;
begin
  select id into strict p from public.profiles where user_id=u and is_active and died_at is null and deleted_at is null;
  insert into public.player_pets(profile_id,breed_id,name,adoption_name,adoption_request_id,adopted_at,last_played_at,energy_after_play)
    values(p,'hamster:syrian','Bowie','Bowie',gen_random_uuid(),now()-interval '100 days',now()-interval '100 days',0) returning id into v_pet;
  perform set_config('request.jwt.claim.sub',u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
  set local role authenticated;
  select * into strict stats from public.get_pet_health(p);
  if stats.energy<>100 or stats.health<>100 or not stats.wellness_check_ready then raise exception 'offline_recovery_failed'; end if;
  begin
    perform public.perform_pet_basic_care(p,v_pet,'wellness_check');
    raise exception 'unhoused_check_allowed';
  exception when raise_exception then
    if sqlerrm<>'pet_care_requires_home' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',other_u::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',other_u,'role','authenticated')::text,true);
  if exists(select 1 from public.get_pet_health(p)) then raise exception 'foreign_health_read'; end if;
  reset role;
end $health$;
rollback;
