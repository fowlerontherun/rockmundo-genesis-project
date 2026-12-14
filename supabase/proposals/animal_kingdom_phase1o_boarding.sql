-- Phase 1O candidate: free emergency boarding episodes, after Phase 1N.
-- No commercial operator, charges, ageing or care simulation in this candidate.
create table animal_kingdom.emergency_boarding (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.player_pets(id) on delete cascade,
  admitted_at timestamptz not null default now(),
  returned_at timestamptz,
  check (returned_at is null or returned_at >= admitted_at)
);
create unique index emergency_boarding_one_open_per_pet
  on animal_kingdom.emergency_boarding(pet_id) where returned_at is null;
alter table animal_kingdom.emergency_boarding enable row level security;
revoke all on animal_kingdom.emergency_boarding from public,anon,authenticated;

-- Same lock order as adoption and rename. No client-supplied times or placement.
create function animal_kingdom.reconcile_emergency_boarding(p_profile_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_housed boolean;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for update;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  v_housed := animal_kingdom.has_approved_housing(p_profile_id);
  if v_housed then
    update animal_kingdom.emergency_boarding eb set returned_at=greatest(clock_timestamp(),eb.admitted_at)
    from public.player_pets pp where pp.id=eb.pet_id and pp.profile_id=p_profile_id and eb.returned_at is null;
  else
    insert into animal_kingdom.emergency_boarding(pet_id)
    select pp.id from public.player_pets pp where pp.profile_id=p_profile_id
    on conflict(pet_id) where returned_at is null do nothing;
  end if;
end $$;
revoke all on function animal_kingdom.reconcile_emergency_boarding(uuid) from public,anon,authenticated;
grant execute on function animal_kingdom.reconcile_emergency_boarding(uuid) to authenticated;

create function public.reconcile_pet_boarding(p_profile_id uuid)
returns void language sql security invoker set search_path=pg_catalog as $$
  select animal_kingdom.reconcile_emergency_boarding(p_profile_id);
$$;
revoke all on function public.reconcile_pet_boarding(uuid) from public,anon,authenticated;
grant execute on function public.reconcile_pet_boarding(uuid) to authenticated;

-- Live housing always takes precedence over the stored episode when deciding
-- whether reconciliation is needed. No writes from the status reader.
create or replace function animal_kingdom.pet_care_status(p_profile_id uuid)
returns table(pet_id uuid,care_status text)
language plpgsql security definer set search_path=pg_catalog as $$
declare
  v_housed boolean;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id() then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid()
    and p.is_active is true and p.deleted_at is null and p.died_at is null for share;
  if not found then raise exception 'active_profile_required' using errcode='42501'; end if;
  v_housed := animal_kingdom.has_approved_housing(p_profile_id);
  return query select pp.id,
    case when v_housed and eb.id is not null then 'return_home_available'
         when v_housed then 'approved_home'
         when eb.id is not null then 'temporary_boarding'
         else 'temporary_care_required' end::text
    from public.player_pets pp
    left join animal_kingdom.emergency_boarding eb on eb.pet_id=pp.id and eb.returned_at is null
    where pp.profile_id=p_profile_id order by pp.id;
end $$;
