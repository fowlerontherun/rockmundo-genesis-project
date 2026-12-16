#!/usr/bin/env bash
# GitHub hosted disposable runner only; no linked or remote database operations.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || { echo "Requires disposable GitHub-hosted runner"; exit 2; }
unset DATABASE_URL SUPABASE_DB_URL SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD PGHOST PGPORT PGUSER PGPASSWORD PGSERVICE PGSERVICEFILE PGOPTIONS
command -v supabase
command -v docker
command -v psql
[[ "$(supabase --version)" == 2.31.8 ]] || { echo "Unexpected CLI version"; exit 2; }
source scripts/festivals/assert-safe-test-database.sh
export FESTIVAL_TEST_DATABASE_CONFIRMED=true
db='postgresql://postgres:postgres@127.0.0.1:54322/postgres'
festival_assert_safe_test_database "$db"
trap 'supabase stop --no-backup || true' EXIT
node --test scripts/supabase/animal-kingdom-band-permission-replay.test.mjs scripts/supabase/animal-kingdom-skill-catalogue.test.mjs scripts/supabase/animal-kingdom-banking-enum-replay.test.mjs
supabase start
supabase db reset --local
supabase migration list --local
psql_cmd=(psql "$db" -X -v ON_ERROR_STOP=1)
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_relationship_replay_contract.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_fixture.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1b.sql
# Pin the harness to our fresh fixture accounts, never arbitrary seeded accounts.
"${psql_cmd[@]}" -c "select set_config('animal_kingdom.test_user_one','a1100000-0000-4000-8000-000000000001',false), set_config('animal_kingdom.test_user_two','a1100000-0000-4000-8000-000000000002',false)" -f supabase/tests/animal_kingdom_phase1b_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1f_housing.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_housing_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1k_naming.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_naming_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1n_care_status.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_care_status_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1o_boarding.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_boarding_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1o_offline_boarding.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_offline_boarding_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1p_scheduler.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_scheduler_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1q_basic_welfare.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_basic_welfare_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1s_health_energy.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_health_energy_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1u_life_stages.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_life_stage_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1v_lifetimes.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_lifetimes_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_phase1x_lifecycle_sweep.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_lifecycle_sweep_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_individual_appearance.sql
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
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_litter_planning_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_companion_benefits.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_adoption_journey_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_skill_catalogue.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_video_release_guard.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_video_release_guard_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_skill_write_guard.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_skill_write_guard_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_skill_books.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_skill_books_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_care_skill_xp.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_care_skill_status.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_care_skill_xp_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_enrichment_training.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_enrichment_status.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_personality_effects.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_personality_welfare_effects.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_full_schema_enrichment_training_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_university_courses.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_university_courses_harness.sql
"${psql_cmd[@]}" --single-transaction -f supabase/proposals/animal_kingdom_mentors.sql
"${psql_cmd[@]}" -f supabase/tests/animal_kingdom_mentors_harness.sql
"${psql_cmd[@]}" <<'SQL'
do $$
begin
  if exists(select 1 from public.player_pets) or exists(select 1 from public.pet_breeds where adoption_enabled)
    or exists(select 1 from animal_kingdom.adoption_capacity)
    or exists(select 1 from animal_kingdom.housing_approvals)
    or exists(select 1 from animal_kingdom.emergency_boarding)
    or exists(select 1 from animal_kingdom.pet_lifetimes)
    or exists(select 1 from public.pet_appearances)
    or exists(select 1 from public.pet_personalities)
    or exists(select 1 from animal_kingdom.pet_genomes)
    or exists(select 1 from animal_kingdom.pet_parentage)
    or exists(select 1 from animal_kingdom.breeding_invitations)
    or exists(select 1 from animal_kingdom.breeder_opt_ins)
    or exists(select 1 from animal_kingdom.breeding_housing_approvals)
    or exists(select 1 from animal_kingdom.offspring_space_reservations)
    or exists(select 1 from animal_kingdom.pet_pregnancies)
    or exists(select 1 from animal_kingdom.pregnancy_space_commitments)
    or exists(select 1 from animal_kingdom.pregnancy_genome_snapshots)
    or exists(select 1 from animal_kingdom.offspring_plans)
    or exists(select 1 from animal_kingdom.offspring_personality_plans)
    or exists(select 1 from animal_kingdom.pregnancy_personality_snapshots)
    or exists(select 1 from animal_kingdom.pregnancy_start_control where enabled)
    or exists(select 1 from animal_kingdom.litter_planning_control where enabled)
    or exists(select 1 from animal_kingdom.breeding_invitation_control where enabled)
    or exists(select 1 from public.education_mentors where left(focus_skill,7)='animal_' and (is_active is distinct from false or is_discoverable is distinct from false))
    or exists(select 1 from public.player_master_discoveries d join public.education_mentors m on m.id=d.mentor_id where left(m.focus_skill,7)='animal_')
    or exists(select 1 from public.player_mentor_sessions s join public.education_mentors m on m.id=s.mentor_id where left(m.focus_skill,7)='animal_')
    or exists(select 1 from public.skill_books where left(skill_slug,7)='animal_' and is_active is distinct from false)
    or exists(select 1 from public.player_book_purchases p join public.skill_books b on b.id=p.book_id where left(b.skill_slug,7)='animal_')
    or exists(select 1 from public.player_book_reading_sessions s join public.skill_books b on b.id=s.book_id where left(b.skill_slug,7)='animal_')
    or exists(select 1 from public.player_skill_books where left(skill_focus,7)='animal_')
    or exists(select 1 from public.skill_progress where left(skill_slug::text,7)='animal_')
    or exists(select 1 from animal_kingdom.care_skill_control where enabled)
    or exists(select 1 from animal_kingdom.care_skill_cooldowns)
    or exists(select 1 from animal_kingdom.enrichment_training_control where enabled)
    or exists(select 1 from animal_kingdom.personality_effect_control where enabled)
    or exists(select 1 from animal_kingdom.pet_enrichment_progress)
    or exists(select 1 from public.university_courses where left(skill_slug,7)='animal_' and is_active is distinct from false)
    or exists(select 1 from public.player_university_enrollments e join public.university_courses c on c.id=e.course_id where left(c.skill_slug,7)='animal_')
    or exists(select 1 from public.skill_definitions where category='Animal Kingdom' and (is_active or not is_hidden or is_practiceable))
    or exists(select 1 from animal_kingdom.companion_benefit_control where enabled)
    or exists(select 1 from public.wellness_activity_log where catalog_slug='pet-companionship-v1')
    or exists(select 1 from animal_kingdom.lifetime_control where enabled)
    or exists(select 1 from animal_kingdom.boarding_scheduler_control where enabled or next_after is not null or last_tick_at is not null or last_memorialized<>0) then
    raise exception 'fixture_left_adoption_enabled';
  end if;
end $$;
SQL
echo "Animal Kingdom full-schema adoption gate passed"
