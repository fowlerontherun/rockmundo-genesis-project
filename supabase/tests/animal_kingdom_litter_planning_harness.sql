-- CI-only, after all candidates. Use the second fixture character and existing home.
begin;
select set_config('animal_kingdom.journey_profile','10000000-0000-0000-0000-000000000002',true),
 set_config('animal_kingdom.journey_user','20000000-0000-0000-0000-000000000002',true),
 set_config('animal_kingdom.journey_other_home','43000000-0000-0000-0000-000000000002',true),
 set_config('animal_kingdom.journey_home','43000000-0000-0000-0000-000000000001',true),
 set_config('animal_kingdom.journey_other_profile','10000000-0000-0000-0000-000000000001',true),
 set_config('animal_kingdom.journey_other_user','20000000-0000-0000-0000-000000000001',true);
savepoint before_litter;
\ir animal_kingdom_litter_planning_journey.sql
rollback to before_litter;

-- Force both rare branches through planning, retries, nursery and birth.
-- Only this disposable transaction replaces the draw. Other streams are unchanged.
alter function animal_kingdom.offspring_draw_v1(uuid,integer,text) rename to original_draw_v1;
create function animal_kingdom.offspring_draw_v1(p_pregnancy uuid,p_ordinal integer,p_stream text)
returns bigint language sql immutable strict security invoker set search_path=pg_catalog as $$
  select case when p_stream='pigment-mutation' then p_ordinal-1
    else animal_kingdom.original_draw_v1(p_pregnancy,p_ordinal,p_stream) end;
$$;
\ir animal_kingdom_litter_planning_journey.sql
do $$
begin
  if (select count(distinct pigment_mutation) from animal_kingdom.offspring_plans
      where pigment_mutation in ('maternal','paternal'))<>2 then
    raise exception 'forced_mutations_missing';
  end if;
end $$;
rollback;
