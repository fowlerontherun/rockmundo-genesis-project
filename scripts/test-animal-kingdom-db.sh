#!/usr/bin/env bash
# CI ONLY: creates roles and schema in a fresh disposable database.
set -euo pipefail
# Refuse remote or arbitrary database URLs and never read production credentials.
export PGHOST=127.0.0.1 PGPORT=54329 PGDATABASE=animal_kingdom_ci PGUSER=postgres
export PGPASSWORD=animal_kingdom_ci_only
unset DATABASE_URL SUPABASE_DB_URL PGSERVICE PGSERVICEFILE PGOPTIONS
psql_cmd=(psql -X -v ON_ERROR_STOP=1)
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_disposable_fixture.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1b.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_phase1b_harness.sql
# Harness rolls back; verify additional role boundaries and the one-slot race.
"${psql_cmd[@]}" <<'SQL'
do $$
begin
  if has_table_privilege('anon','public.player_pets','SELECT')
     or has_function_privilege('anon','public.adopt_pet(uuid,text,text,uuid)','EXECUTE')
     or has_table_privilege('authenticated','public.player_pets','INSERT')
     or has_table_privilege('authenticated','public.pet_breeds','UPDATE')
     or has_table_privilege('authenticated','animal_kingdom.adoption_capacity','INSERT') then
    raise exception 'unexpected_client_privilege';
  end if;
end $$;
update public.pet_breeds set adoption_enabled=true where id='hamster:syrian';
insert into animal_kingdom.adoption_capacity values ('10000000-0000-0000-0000-000000000001',1);
SQL
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
adopt() {
  "${psql_cmd[@]}" -v request_id="$1" <<'SQL'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
select (public.adopt_pet('10000000-0000-0000-0000-000000000001','hamster:syrian','Bowie',:'request_id'::uuid)).id;
select pg_sleep(0.5);
commit;
SQL
}
adopt 30000000-0000-0000-0000-000000000001 >"$tmp/first" 2>&1 & p1=$!
adopt 30000000-0000-0000-0000-000000000002 >"$tmp/second" 2>&1 & p2=$!
s1=0; wait "$p1" || s1=$?
s2=0; wait "$p2" || s2=$?
cat "$tmp/first" "$tmp/second"
if [[ "$s1" -eq 0 && "$s2" -ne 0 ]]; then
  grep -q 'pet_capacity_reached' "$tmp/second"
elif [[ "$s2" -eq 0 && "$s1" -ne 0 ]]; then
  grep -q 'pet_capacity_reached' "$tmp/first"
else
  echo 'Expected exactly one successful adoption'; exit 1
fi
test "$("${psql_cmd[@]}" -Atc "select count(*) from public.player_pets")" = 1
# Test the next candidate against the already verified ownership implementation.
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_housing_fixture.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1f_housing.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_housing_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1k_naming.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_naming_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1n_care_status.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_care_status_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1o_boarding.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_boarding_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1o_offline_boarding.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_offline_boarding_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1p_scheduler.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_scheduler_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1q_basic_welfare.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_basic_welfare_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1s_health_energy.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_health_energy_harness.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_calendar_fixture.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1u_life_stages.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_life_stage_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1v_lifetimes.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_lifetimes_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_phase1x_lifecycle_sweep.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_lifecycle_sweep_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_individual_appearance.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_appearance_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_individual_personality.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_personality_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_founder_genetics.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_founder_genetics_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_parentage.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_parentage_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_breeding_eligibility.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_breeding_eligibility_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_breeding_invitations.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_breeder_opt_in.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_breeding_invitations_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_inheritance_calculator.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_inheritance_calculator_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_breeding_housing.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_litter_planning.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_gestation_recovery.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_gestation_recovery_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_durable_litter_space.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_pregnancy_start.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_offspring_plan.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_offspring_personality.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_birth.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_dog_crosses.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_dog_welfare.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_birth_processing.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_dog_crosses_harness.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_litter_planning_harness.sql
"${psql_cmd[@]}" -f supabase/proposals/animal_kingdom_companion_benefits.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_adoption_journey_harness.sql
echo 'Animal Kingdom isolated database and complete adoption journey checks passed'
