-- CI-only, actual migrated housing and signup schema. All fixture changes roll back.
begin;
do $fixture$
declare
  u uuid := 'a1100000-0000-4000-8000-000000000001';
  other_u uuid := 'a1100000-0000-4000-8000-000000000002';
  p uuid;
  other_p uuid;
  v_city uuid;
  v_country text;
  v_type uuid;
  v_home uuid;
  v_other_home uuid;
begin
  select id into strict p from public.profiles where user_id=u and is_active and died_at is null and deleted_at is null;
  select id into strict other_p from public.profiles where user_id=other_u and is_active and died_at is null and deleted_at is null;
  select id,country into strict v_city,v_country from public.cities where country is not null order by id limit 1;
  update public.profiles set current_city_id=v_city where id in(p,other_p);
  insert into public.housing_types(country,name,tier,base_price,is_active)
    values(v_country,'Animal CI temporary home',1,100,true) returning id into v_type;
  insert into public.player_properties(user_id,profile_id,housing_type_id,country,purchase_price,is_primary,is_rented_out)
    values(u,p,v_type,v_country,100,true,false) returning id into v_home;
  insert into public.player_properties(user_id,profile_id,housing_type_id,country,purchase_price,is_primary,is_rented_out)
    values(other_u,other_p,v_type,v_country,100,true,false) returning id into v_other_home;
  perform set_config('animal_kingdom.journey_other_home',v_other_home::text,true);
  perform set_config('animal_kingdom.journey_profile',p::text,true);
  perform set_config('animal_kingdom.journey_user',u::text,true);
  perform set_config('animal_kingdom.journey_home',v_home::text,true);
  perform set_config('animal_kingdom.journey_other_profile',other_p::text,true);
  perform set_config('animal_kingdom.journey_other_user',other_u::text,true);
end $fixture$;
\ir animal_kingdom_litter_planning_journey.sql
rollback;
