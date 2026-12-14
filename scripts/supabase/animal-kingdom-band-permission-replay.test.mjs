import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

test("historical membership RPC retains named arguments and a valid dollar-quoted body", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20260713193000_band_roles_permissions_responsibilities.sql", import.meta.url), "utf8");
  const start = sql.indexOf("CREATE OR REPLACE FUNCTION public.is_active_band_member(");
  assert.notEqual(start, -1);
  const next = sql.indexOf("CREATE OR REPLACE FUNCTION ", start + 1);
  const definition = sql.slice(start, next === -1 ? undefined : next);
  assert.match(definition, /is_active_band_member\(target_band_id uuid, actor_user_id uuid DEFAULT auth\.uid\(\)\)/);
  const open = definition.match(/\bAS (\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$)\s*\n/);
  assert.ok(open, "valid opening dollar quote required");
  const rest = definition.slice(open.index + open[0].length);
  assert.ok(rest.trimEnd().endsWith(open[1] + ";"), "matching closing dollar quote required");
  assert.match(rest, /bm\.band_id = target_band_id AND bm\.user_id = actor_user_id/);
  assert.match(rest, /COALESCE\(bm\.member_status, 'active'\) = 'active'/);
});

test("historical dismissal RPC explicitly replaces the incompatible composite return", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20260714113531_40594214-1e87-4a6b-8027-f8092a773c51.sql", import.meta.url), "utf8");
  const drop = /DROP FUNCTION IF EXISTS public\.dismiss_company_employee\(uuid,text\);/.exec(sql);
  const create = /CREATE OR REPLACE FUNCTION public\.dismiss_company_employee\(\s*p_employee_id uuid,\s*p_reason text DEFAULT NULL\s*\) RETURNS void/.exec(sql);
  assert.ok(drop && create && drop.index < create.index, "drop exact signature before creating void RPC");
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.dismiss_company_employee\(uuid,text\) TO authenticated;/);
});

test("July band application replay preserves existing argument defaults", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20260714143911_d0c6418d-6071-4612-9b82-3c39a9d8ca17.sql", import.meta.url), "utf8");
  assert.match(sql, /submit_band_application\(\s*band_id uuid,\s*requested_role text DEFAULT 'Guitar',\s*message text DEFAULT NULL\s*\)/);
});

 test("later recruitment definitions retain the original role default", () => {
  for (const file of ["20260714145113_d673b0e9-2ba0-4461-a94b-46965a02d8fd.sql","20260716060903_f504f297-edda-4063-9a44-7dc070a26fed.sql","20260903204623_harden_band_membership_flows.sql"]) {
    const sql = readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
    assert.match(sql, /submit_band_application\(\s*band_id uuid,\s*requested_role text DEFAULT 'Guitar',\s*message text DEFAULT NULL/);
  }
});

test("festival creation and hardening defer until canonical edition and stage dependencies exist", () => {
  const read = file => readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
  const original = read("20260717120000_admin_festival_creation_phase1.sql");
  const hardening = read("20260717153001_harden_festival_creation_phase1_forward.sql");
  const later = read("20260718060607_4fccefa8-b186-4a6d-a823-4b53f508adf4.sql");
  const body = (sql, tag) => sql.split("    RETURN;\n  END IF;\n")[1].split("\nEND;\n$" + tag + "$;")[0];
  assert.match(original, /to_regclass\('public.festival_editions'\) IS NULL/);
  assert.match(hardening, /to_regclass\('public.admin_festival_creation_requests'\) IS NULL/);
  assert.ok(later.indexOf("ADD COLUMN IF NOT EXISTS edition_id") < later.indexOf("-- BEGIN DEFERRED ORIGINAL"));
  assert.match(later, /IF to_regclass\('public.admin_festival_creation_requests'\) IS NOT NULL THEN\s+RETURN;/);
  assert.equal(later.split("-- BEGIN DEFERRED ORIGINAL\n")[1].split("\n-- END DEFERRED ORIGINAL")[0], body(original, "phase1_replay_guard"));
  assert.equal(later.split("-- BEGIN DEFERRED HARDENING\n")[1].split("\n-- END DEFERRED HARDENING")[0], body(hardening, "phase1_hardening_guard"));
});

test("city licence uniqueness uses native enum equality and treats null tiers as equal", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20260717170000_finance_phase4_city_economies.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS city_licence_schedules_unique_idx ON public\.city_licence_schedules\(city_id, licence_type, COALESCE\(company_type,'\*'\), operating_tier, effective_from\) NULLS NOT DISTINCT;/);
});

test("July festival migration extends the existing September festival table before edition backfill", () => {
  const read = file => readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
  const legacy = read("20250919174355_create_festival_tables.sql").split("CREATE TABLE IF NOT EXISTS public.festival_lineups")[0];
  const july = read("20260714152526_046fc197-a25a-4f7d-9a98-f5a0114367e6.sql");
  const alter = july.match(/ALTER TABLE public\.festivals\s+ADD COLUMN IF NOT EXISTS scale[\s\S]*?;/);
  assert.ok(alter, "existing festival rows must receive missing columns");
  for (const column of ["scale", "status", "genre", "description"]) {
    assert.doesNotMatch(legacy, new RegExp("^\\s*" + column + "\\s", "m"));
    assert.match(alter[0], new RegExp("ADD COLUMN IF NOT EXISTS " + column + " text"));
  }
  assert.match(alter[0], /status text NOT NULL DEFAULT 'upcoming'/);
  assert.match(alter[0], /scale text NOT NULL DEFAULT 'small'/);
  assert.ok(alter.index < july.indexOf("CREATE INDEX IF NOT EXISTS festivals_city_id_idx"));
  const edition = read("20260717181518_b88a3bda-6ca8-47fd-9424-fbd2cd539d47.sql");
  assert.match(edition, /WHEN f\.status IN \('upcoming','draft'\) THEN 'planning'/);
  assert.match(edition, /sf\.description/);
});

test("festival callers explicitly select the one-argument membership overload", () => {
  const read = file => readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
  const files = ["20260717182938_b312514b-4a45-46c9-80a3-247768fbafd1.sql","20260717184549_97466ef9-b650-49c8-9de6-5ad61d117656.sql","20260717185203_d1f92719-a339-44ff-ae12-b5a56d7d2486.sql","20291206090000_festival_booking_contracts.sql","20291209090000_festival_performance_sessions.sql","20291210090000_festival_audience_and_outcomes.sql","20291219000000_close_canonical_festival_performance_sessions.sql","20291219010000_festival_performance_readiness_authority.sql","20291219020000_festival_performance_resolution_authority.sql"];
  for (const file of files) {
    const sql = read(file);
    assert.match(sql, /public\.is_active_band_member\(p_band_id => /, file);
    assert.doesNotMatch(sql, /public\.is_active_band_member\(((?:[a-z_][a-z_0-9]*\.)?band_id|p_band_id)\)/, file);
  }
  assert.match(read(files[0]), /FUNCTION public\.is_active_band_member\(p_band_id uuid\)/);
  assert.match(read("20260713193000_band_roles_permissions_responsibilities.sql"), /is_active_band_member\(target_band_id uuid, actor_user_id uuid DEFAULT auth\.uid\(\)\)/);
});

test("historical currency backfill restores the exact immutability trigger atomically", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20260717210000_finance_phase6_multi_currency.sql", import.meta.url), "utf8");
  const block = sql.match(/DO \$currency_backfill\$[\s\S]*?\$currency_backfill\$;/)?.[0];
  assert.ok(block);
  const lock = block.indexOf("LOCK TABLE public.financial_transactions IN ACCESS EXCLUSIVE MODE");
  const check = block.indexOf("tgenabled='O'");
  const disable = block.indexOf("DISABLE TRIGGER trg_prevent_completed_financial_transaction_update");
  const update = block.indexOf("UPDATE public.financial_transactions SET");
  const enable = block.indexOf("ENABLE TRIGGER trg_prevent_completed_financial_transaction_update");
  assert.ok(lock >= 0 && lock < check && check < disable && disable < update && update < enable);
  assert.match(block, /source_currency_code=COALESCE\(source_currency_code,currency_code\), destination_currency_code=COALESCE\(destination_currency_code,currency_code\), source_amount_minor=COALESCE\(source_amount_minor,net_amount_minor\), destination_amount_minor=COALESCE\(destination_amount_minor,net_amount_minor\) WHERE source_currency_code IS NULL OR destination_currency_code IS NULL;/);
  assert.doesNotMatch(block, /DISABLE TRIGGER (ALL|USER)|session_replication_role|EXCEPTION\s+WHEN/i);
});
