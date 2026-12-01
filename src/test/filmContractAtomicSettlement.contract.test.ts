import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  "supabase/migrations/20261019170622_atomic_film_contract_schedule_settlement.sql",
  "utf8",
);
const edge = readFileSync(
  "supabase/functions/process-scheduled-activities/index.ts",
  "utf8",
);
const harness = readFileSync(
  "supabase/tests/film_contract_atomic_settlement_4227.sql",
  "utf8",
);
const authorityMigration = readFileSync(
  "supabase/migrations/20261201070720_lock_film_contract_pay_and_schedules.sql",
  "utf8",
);
const festivalReplay = readFileSync(
  "supabase/migrations/20291218255000_festival_mode_schedule_lock.sql",
  "utf8",
);
const authorityHarness = readFileSync(
  "supabase/tests/film_contract_authority_4227.sql",
  "utf8",
);

describe("film contract atomic completion authority (#4227)", () => {
  it("locks schedule and contract before granting rewards", () => {
    expect(sql).toContain("WHERE id=p_activity_id FOR UPDATE");
    expect(sql).toContain("WHERE id=p_contract_id FOR UPDATE");
    expect(sql).toContain("film_settlement_schedule_mismatch");
    expect(sql).toContain("film_settlement_account_mismatch");
    expect(sql).toContain("film_settlement_profile_not_owned");
    expect(sql).toContain("scheduled_end > now()");
    expect(sql).toContain("filming_not_finished");
    expect(sql).toContain("v_contract.status NOT IN ('accepted','filming')");
  });

  it("settles contracted cash and fame once per contract to its scheduled profile", () => {
    expect(sql).toContain("contract_id uuid PRIMARY KEY");
    expect(sql).toContain("activity_id uuid NOT NULL UNIQUE");
    expect(sql).toContain("film_settlement_replayed_with_different_activity");
    expect(sql).toContain("v_contract.compensation::bigint");
    expect(sql).toContain("v_contract.total_pay_cents");
    expect(sql).toContain("v_contract.fame_boost");
    expect(sql).toContain("SET\n cash=cash+v_pay,\n fame=fame+v_fame");
    expect(sql).toContain("WHERE id=v_profile.id");
    expect(sql).toContain("status='completed',completed_at=now()");
    expect(sql).toContain("'already_settled'");
  });

  it("restricts a settlement receipt and RPC to service-role execution", () => {
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("REVOKE ALL ON public.film_contract_settlements FROM PUBLIC,anon,authenticated");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.settle_film_contract_atomic(uuid,uuid)");
    expect(sql).toContain("TO service_role");
  });

  it("removes all independent film reward writes from Edge", () => {
    expect(edge).not.toContain("increment_user_cash");
    expect(edge).not.toContain("increment_user_fame");
    expect(edge).toContain("'settle_film_contract_atomic'");
    expect(edge).toContain("p_activity_id: activity.id");
    expect(edge).toContain("p_contract_id: contractId");
    expect(edge).toContain("activity.activity_type === 'film_production'");
    expect(edge).toContain("continue;");
    expect(edge).toContain("Film activity is missing its contract");
    expect(edge).toContain("Film settlement rejected");
    expect(edge).toContain("settlement?.settled === true");
  });

  it("keeps a rollback-only, no-production-payout regression suite", () => {
    expect(harness).toContain("BEGIN;");
    expect(harness).toContain("ROLLBACK;");
    expect(harness).toContain("film_cash_fame_double_settlement");
    expect(harness).toContain("film_profile_reward_incorrect");
    expect(harness).toContain("film_receipt_or_schedule_commit_incomplete");
    expect(harness).toContain("film_forged_contract_allowed");
    expect(harness).toContain("film_injected_outer_transaction_failure");
    expect(harness).toContain("film_failure_injection_left_partial_rewards");
  });

  it("prevents players from changing film payout terms or forging a due schedule", () => {
    expect(authorityMigration).toContain("REVOKE UPDATE ON public.player_film_contracts FROM PUBLIC, anon, authenticated");
    expect(authorityMigration).toContain('DROP POLICY IF EXISTS "Users can update own film_contracts"');
    expect(authorityMigration).toContain("REVOKE TRUNCATE ON public.player_film_contracts, public.player_scheduled_activities");
    for (const policy of ["create", "update", "delete"]) {
      expect(authorityMigration).toContain(`"Users can ${policy} their own scheduled activities"`);
    }
    expect(authorityMigration.match(/activity_type NOT IN \('festival_attendance', 'film_production'\)/g)).toHaveLength(4);
    expect(festivalReplay.match(/activity_type NOT IN \('festival_attendance', 'film_production'\)/g)).toHaveLength(4);
    expect(authorityHarness).toContain("film_untrusted_table_writes_allowed");
    expect(authorityHarness).toContain("film_schedule_update_transition_not_guarded");
  });
});
