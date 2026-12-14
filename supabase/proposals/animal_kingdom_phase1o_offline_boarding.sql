-- Phase 1O follow-up: bounded offline admissions, after boarding candidate.
-- Backend only; no JWT impersonation and no automatic return to a house.
-- Caller repeats pages until next_after is null, then starts a new sweep.
-- No scheduler or deployment is installed by this proposal.
create function animal_kingdom.admit_offline_boarding_batch(p_after uuid default null,p_limit integer default 50)
returns table(processed integer,admitted integer,next_after uuid)
language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_profile uuid;
  v_processed integer := 0;
  v_admitted integer := 0;
  v_inserted integer;
  v_last uuid;
begin
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception 'invalid_boarding_batch_limit' using errcode='22023';
  end if;
  -- Visit every living, non-deleted character with pets, even if not selected.
  -- Lock in UUID order, using the same profile-first order as player actions.
  for v_profile in
    select p.id from public.profiles p
    where p.deleted_at is null and p.died_at is null
      and (p_after is null or p.id>p_after)
      and exists(select 1 from public.player_pets pp where pp.profile_id=p.id)
    order by p.id limit p_limit for update of p
  loop
    v_processed := v_processed+1;
    v_last := v_profile;
    if not animal_kingdom.has_approved_housing(v_profile) then
      insert into animal_kingdom.emergency_boarding(pet_id)
      select pp.id from public.player_pets pp where pp.profile_id=v_profile
      on conflict(pet_id) where returned_at is null do nothing;
      get diagnostics v_inserted = row_count;
      v_admitted := v_admitted+v_inserted;
    end if;
  end loop;
  return query select v_processed,v_admitted,case when v_processed=p_limit then v_last else null::uuid end;
end $$;
revoke all on function animal_kingdom.admit_offline_boarding_batch(uuid,integer) from public,anon,authenticated,service_role;
grant usage on schema animal_kingdom to service_role;
grant execute on function animal_kingdom.admit_offline_boarding_batch(uuid,integer) to service_role;

create function public.admit_offline_pet_boarding(p_after uuid default null,p_limit integer default 50)
returns table(processed integer,admitted integer,next_after uuid)
language sql security invoker set search_path=pg_catalog as $$
  select * from animal_kingdom.admit_offline_boarding_batch(p_after,p_limit);
$$;
revoke all on function public.admit_offline_pet_boarding(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.admit_offline_pet_boarding(uuid,integer) to service_role;
