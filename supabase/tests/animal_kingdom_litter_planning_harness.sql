-- CI-only, after all candidates. Use the second fixture character and existing home.
begin;
select set_config('animal_kingdom.journey_profile','10000000-0000-0000-0000-000000000002',true),
 set_config('animal_kingdom.journey_user','20000000-0000-0000-0000-000000000002',true),
 set_config('animal_kingdom.journey_other_home','43000000-0000-0000-0000-000000000002',true),
 set_config('animal_kingdom.journey_home','43000000-0000-0000-0000-000000000001',true),
 set_config('animal_kingdom.journey_other_profile','10000000-0000-0000-0000-000000000001',true),
 set_config('animal_kingdom.journey_other_user','20000000-0000-0000-0000-000000000001',true);
\ir animal_kingdom_litter_planning_journey.sql
rollback;
