-- Undeployed candidate; requires the canonical animal skill catalogue.
-- Protect the new animal namespace without changing existing music skill rules.
-- Direct client writes to animal progress are never allowed, even after launch.
create policy animal_skill_progress_insert_guard on public.skill_progress
as restrictive for insert to public
with check(left(skill_slug::text,7)<>'animal_');
create policy animal_skill_progress_update_guard on public.skill_progress
as restrictive for update to public
using(left(skill_slug::text,7)<>'animal_')
with check(left(skill_slug::text,7)<>'animal_');
create policy animal_skill_progress_delete_guard on public.skill_progress
as restrictive for delete to public
using(left(skill_slug::text,7)<>'animal_');

-- Internal, exact-slug graph check. No client-facing arbitrary-profile lookup.
-- All ancestors must be active and each required edge satisfied, even if a
-- legacy generic skill gate only looks at one parent or a different table.
create function animal_kingdom.animal_skill_prerequisites_met(p_profile_id uuid,p_slug text)
returns boolean language sql stable security invoker set search_path=pg_catalog as $gate$
  with recursive root as (
    select id from public.skill_definitions
    where slug=p_slug and left(slug::text,7)='animal_' and category='Animal Kingdom'
      and is_active and not is_hidden
  ), graph(skill_id,prerequisite_id,required_level) as (
    select p.skill_id,p.prerequisite_skill_id,p.required_level
    from public.skill_prerequisites p join root r on r.id=p.skill_id
    where p.prerequisite_type='required'
    union
    select p.skill_id,p.prerequisite_skill_id,p.required_level
    from public.skill_prerequisites p join graph g on p.skill_id=g.prerequisite_id
    where p.prerequisite_type='required'
  )
  select exists(select 1 from root)
    and exists(select 1 from public.profiles p where p.id=p_profile_id and p.deleted_at is null and p.died_at is null)
    and not exists(select 1 from graph g join root r on g.prerequisite_id=r.id)
    and not exists(
      select 1 from graph g
      left join public.skill_definitions parent on parent.id=g.prerequisite_id
      where parent.id is null or not coalesce(parent.is_active,false) or coalesce(parent.is_hidden,true)
        or parent.category is distinct from 'Animal Kingdom'
        or not exists(select 1 from public.skill_progress sp
          where sp.profile_id=p_profile_id and sp.skill_slug=parent.slug
          and sp.current_level>=g.required_level)
    );
$gate$;
revoke all on function animal_kingdom.animal_skill_prerequisites_met(uuid,text) from public,anon,authenticated,service_role;

-- Protect server-side paths too (including existing definer XP functions).
-- This is a backstop, not an XP-granting API. Keep every definition inactive
-- until the authorized learning routes have their own transaction checks.
create function animal_kingdom.guard_animal_skill_progress()
returns trigger language plpgsql security definer set search_path=pg_catalog as $guard$
declare
  v_max integer;
begin
  if tg_op='UPDATE' then
    if (left(old.skill_slug::text,7)='animal_' or left(new.skill_slug::text,7)='animal_')
      and (old.skill_slug is distinct from new.skill_slug or old.profile_id is distinct from new.profile_id) then
      raise exception 'animal_skill_identity_immutable' using errcode='42501';
    end if;
  end if;
  if left(new.skill_slug::text,7)<>'animal_' then return new; end if;
  if not animal_kingdom.animal_skill_prerequisites_met(new.profile_id,new.skill_slug::text) then
    raise exception 'animal_skill_locked' using errcode='42501';
  end if;
  select max_level into strict v_max from public.skill_definitions where slug=new.skill_slug;
  if new.current_level is null or new.current_level not between 1 and v_max
    or new.current_xp is null or new.current_xp<0 then
    raise exception 'invalid_animal_skill_progress' using errcode='22023';
  end if;
  return new;
end $guard$;
revoke all on function animal_kingdom.guard_animal_skill_progress() from public,anon,authenticated,service_role;
create trigger animal_skill_progress_write_guard
before insert or update on public.skill_progress
for each row execute function animal_kingdom.guard_animal_skill_progress();
