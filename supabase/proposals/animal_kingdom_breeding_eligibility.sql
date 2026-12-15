-- Undeployed eligibility diagnostics. No approval, invitation or breeding API.
-- Provisional game calendar bounds only; NOT real animal breeding advice.
create table animal_kingdom.breeding_rules (
  breed_id text primary key references public.pet_breeds(id),
  minimum_age_days integer,
  maximum_age_days integer,
  recovery_days integer,
  check ((minimum_age_days is null and maximum_age_days is null and recovery_days is null)
    or (minimum_age_days is not null and maximum_age_days is not null and recovery_days is not null
      and minimum_age_days>0 and maximum_age_days>=minimum_age_days and recovery_days>0))
);
insert into animal_kingdom.breeding_rules(breed_id,minimum_age_days,maximum_age_days,recovery_days)
select id,case when id='hamster:syrian' then 120 end,
  case when id='hamster:syrian' then 360 end,
  case when id='hamster:syrian' then 90 end from public.pet_breeds;
alter table animal_kingdom.breeding_rules enable row level security;
revoke all on animal_kingdom.breeding_rules from public,anon,authenticated,service_role;

-- Internal diagnostics only. Read the canonical calendar once. No client-supplied
-- ages, sex, consent, welfare or capacity, and no claim of final eligibility.
create function animal_kingdom.breeding_pair_blockers(p_a uuid,p_b uuid)
returns text[] language plpgsql stable security invoker set search_path=pg_catalog as $checks$
declare
  a public.player_pets;
  b public.player_pets;
  ga animal_kingdom.pet_genomes;
  gb animal_kingdom.pet_genomes;
  rule animal_kingdom.breeding_rules;
  v_count integer;
  v_rate numeric;
  v_today integer;
  v_date record;
  v_related text;
  blockers text[]:=array['breeding_release_locked','owner_consent_not_implemented','offspring_capacity_not_implemented','recovery_history_not_implemented','breeding_housing_review_required']::text[];
begin
  if p_a is null or p_b is null then return array_append(blockers,'pet_missing'); end if;
  if p_a=p_b then return array_append(blockers,'same_pet'); end if;
  select * into a from public.player_pets where id=p_a;
  if not found then return array_append(blockers,'pet_missing'); end if;
  select * into b from public.player_pets where id=p_b;
  if not found then return array_append(blockers,'pet_missing'); end if;
  if a.memorialized_at is not null or b.memorialized_at is not null then blockers:=array_append(blockers,'memorial_pet'); end if;
  if (select count(*) from public.profiles p where p.id in(a.profile_id,b.profile_id)
    and p.is_active is true and p.deleted_at is null and p.died_at is null)
    <>(case when a.profile_id=b.profile_id then 1 else 2 end) then blockers:=array_append(blockers,'owner_unavailable'); end if;
  if a.breed_id<>b.breed_id then blockers:=array_append(blockers,'breed_pair_not_supported'); end if;
  select * into rule from animal_kingdom.breeding_rules where breed_id=a.breed_id;
  if not found or rule.minimum_age_days is null or a.breed_id<>'hamster:syrian' or b.breed_id<>'hamster:syrian' then
    return array_append(blockers,'breed_rules_unverified');
  end if;
  select * into ga from animal_kingdom.pet_genomes where pet_id=a.id;
  select * into gb from animal_kingdom.pet_genomes where pet_id=b.id;
  if ga.pet_id is null or gb.pet_id is null then blockers:=array_append(blockers,'genome_missing');
  elsif ga.sex=gb.sex then blockers:=array_append(blockers,'same_sex'); end if;
  v_related:=animal_kingdom.pet_relatedness(a.id,b.id);
  if v_related is distinct from 'unrelated_in_model' then blockers:=array_append(blockers,'ancestry_'||coalesce(v_related,'unknown')); end if;
  select count(*)::integer,min(real_world_days_per_game_month::numeric) into v_count,v_rate
    from public.game_calendar_config where is_active;
  if v_count<>1 or v_rate is null or v_rate<1 or a.birth_calendar_days_per_month is distinct from v_rate
    or b.birth_calendar_days_per_month is distinct from v_rate or a.birth_game_day_index is null or b.birth_game_day_index is null then
    blockers:=array_append(blockers,'calendar_review_required');
  else
    select * into strict v_date from public.rockmundo_game_date_at(now());
    v_today:=(v_date.game_year-1)*360+(v_date.game_month-1)*30+v_date.game_day-1;
    if v_today-a.birth_game_day_index not between rule.minimum_age_days and rule.maximum_age_days
      or v_today-b.birth_game_day_index not between rule.minimum_age_days and rule.maximum_age_days then
      blockers:=array_append(blockers,'age_outside_window');
    end if;
  end if;
  if exists(select 1 from animal_kingdom.emergency_boarding where pet_id in(a.id,b.id) and returned_at is null) then
    blockers:=array_append(blockers,'temporary_boarding');
  end if;
  if a.last_fed_at is null or b.last_fed_at is null or a.last_fed_at>now() or b.last_fed_at>now()
    or a.last_fed_at<now()-interval '12 hours' or b.last_fed_at<now()-interval '12 hours' then
    blockers:=array_append(blockers,'recent_feeding_required');
  end if;
  if a.last_wellness_check_at is null or b.last_wellness_check_at is null or a.last_wellness_check_at>now() or b.last_wellness_check_at>now()
    or a.last_wellness_check_at<now()-interval '24 hours' or b.last_wellness_check_at<now()-interval '24 hours' then
    blockers:=array_append(blockers,'recent_wellness_check_required');
  end if;
  -- A timestamp is not veterinary clearance; no current pilot capacity permits a litter.
  return blockers;
end $checks$;
revoke all on function animal_kingdom.breeding_pair_blockers(uuid,uuid) from public,anon,authenticated,service_role;
