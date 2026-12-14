-- Phase 1U candidate: canonical calendar birthdays and read-only life stages.
-- Syrian pilot only. No death transition, breeding eligibility or rewards.
-- Adoption starts at a provisional two game months old. A calendar rate
-- change requires explicit re-anchoring rather than silently ageing a pet.
alter table public.player_pets
  add column birth_game_day_index integer check(birth_game_day_index>=0),
  add column birth_calendar_days_per_month numeric check(birth_calendar_days_per_month>0),
  add constraint pet_birth_anchor_pair check((birth_game_day_index is null)=(birth_calendar_days_per_month is null));

create function animal_kingdom.initialize_pet_birth_anchor()
returns trigger language plpgsql security definer set search_path=pg_catalog as $birth$
declare
  v_rate numeric;
  g record;
begin
  if new.breed_id<>'hamster:syrian' then return new; end if;
  if new.birth_game_day_index is not null then return new; end if;
  select real_world_days_per_game_month::numeric into strict v_rate
    from public.game_calendar_config where is_active;
  if v_rate is null or v_rate<1 then raise exception 'pet_calendar_unavailable'; end if;
  select * into strict g from public.rockmundo_game_date_at(new.adopted_at);
  new.birth_game_day_index:=greatest(0,(g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1-60);
  new.birth_calendar_days_per_month:=v_rate;
  return new;
end $birth$;
revoke all on function animal_kingdom.initialize_pet_birth_anchor() from public,anon,authenticated,service_role;
create trigger initialize_pet_birth_anchor
before insert or update of birth_game_day_index on public.player_pets
for each row execute function animal_kingdom.initialize_pet_birth_anchor();
update public.player_pets set birth_game_day_index=null where breed_id='hamster:syrian' and birth_game_day_index is null;

-- Private read helper, with explicit active-character authorization because
-- calendar configuration and breed data may have different RLS policies.
create function animal_kingdom.pet_life_stage(p_profile_id uuid)
returns table(pet_id uuid,age_game_days integer,life_stage text,birthday_game_month integer,birthday_game_day integer,lifespan_min_game_days integer,lifespan_max_game_days integer,calendar_aligned boolean)
language plpgsql stable security definer set search_path=pg_catalog as $life$
declare
  v_rate numeric;
  v_count integer;
  v_today integer;
  g record;
begin
  if auth.uid() is null or p_profile_id is null or p_profile_id is distinct from public.current_active_player_profile_id()
    or not exists(select 1 from public.profiles p where p.id=p_profile_id and p.user_id=auth.uid() and p.is_active is true and p.deleted_at is null and p.died_at is null) then
    raise exception 'active_profile_required' using errcode='42501';
  end if;
  select count(*)::integer,min(real_world_days_per_game_month::numeric) into v_count,v_rate
    from public.game_calendar_config where is_active;
  if v_count=1 and v_rate>=1 then
    select * into strict g from public.rockmundo_game_date_at(now());
    v_today:=(g.game_year-1)*360+(g.game_month-1)*30+g.game_day-1;
  end if;
  return query
  with ages as (
    select pp.id,pp.birth_game_day_index as birth_index,
      case when v_today is not null and pp.birth_calendar_days_per_month=v_rate and v_today>=pp.birth_game_day_index
        then v_today-pp.birth_game_day_index else null end as age_days,
      ceil(b.lifespan_min_years*360)::integer as min_days,
      floor(b.lifespan_max_years*360)::integer as max_days
    from public.player_pets pp join public.pet_breeds b on b.id=pp.breed_id
    where pp.profile_id=p_profile_id and pp.breed_id='hamster:syrian'
  )
  select a.id,a.age_days,
    case when a.age_days is null then 'calendar_review_required'
         when a.age_days<120 then 'young'
         when a.age_days<ceil(a.min_days*0.75) then 'adult'
         else 'senior' end::text,
    (a.birth_index%360)/30+1,a.birth_index%30+1,a.min_days,a.max_days,a.age_days is not null
  from ages a order by a.id;
end $life$;
revoke all on function animal_kingdom.pet_life_stage(uuid) from public,anon,authenticated;
grant execute on function animal_kingdom.pet_life_stage(uuid) to authenticated;

create function public.get_pet_life_stage(p_profile_id uuid)
returns table(pet_id uuid,age_game_days integer,life_stage text,birthday_game_month integer,birthday_game_day integer,lifespan_min_game_days integer,lifespan_max_game_days integer,calendar_aligned boolean)
language sql stable security invoker set search_path=pg_catalog as $life$
  select * from animal_kingdom.pet_life_stage(p_profile_id);
$life$;
revoke all on function public.get_pet_life_stage(uuid) from public,anon,authenticated;
grant execute on function public.get_pet_life_stage(uuid) to authenticated;
