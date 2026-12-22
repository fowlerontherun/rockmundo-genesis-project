import { replayTreasury } from "./treasury.mjs";
import { validateCurrency } from "./currency.mjs";
// Deliberately in-memory only. Never accepts a database URL or writes migration files.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = file => readFileSync(new URL("../../supabase/migrations/" + file, import.meta.url), "utf8");
const ledger = migration("20260719120000_finance_phase7_banking_credit.sql");
const savings = migration("20260719210000_finance_phase7_5_savings_personal_banking.sql");
const facade = migration("20260722102540_b1796c0a-adea-432b-8880-ed3e37b89a2c.sql");
const table = (sql, name) => {
  const start = sql.indexOf("CREATE TABLE IF NOT EXISTS public." + name + " (");
  assert(start >= 0, name);
  return sql.slice(start, sql.indexOf(";", start) + 1);
};

const db = new PGlite();
const read = async sql => (await db.query(sql)).rows;
try {
  // Small prerequisites, real canonical table definitions and the entire competing migration.
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT null::uuid';
    CREATE TYPE public.financial_owner_type AS ENUM ('player','band','company');
    CREATE TABLE public.banking_providers (id uuid PRIMARY KEY);
    CREATE TABLE public.financial_accounts (id uuid PRIMARY KEY, owner_type public.financial_owner_type,
      owner_id uuid, default_currency_code text NOT NULL, is_primary boolean, available_balance_minor bigint);
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid, is_active boolean, cash bigint);
    CREATE TABLE public.band_members (band_id uuid, profile_id uuid);
    ${ledger.split("\n").filter(line => line.startsWith("DO $$ BEGIN CREATE TYPE public.bank_account_")).join("\n")}
    ${table(ledger, "bank_accounts")}
    ${table(savings, "savings_goals")}
    INSERT INTO banking_providers SELECT gen_random_uuid();
    INSERT INTO financial_accounts VALUES(gen_random_uuid(),'player',gen_random_uuid(),'EUR',true,12345);
    INSERT INTO bank_accounts(provider_id,owner_type,owner_id,linked_finance_account_id,account_type,currency_code)
      SELECT p.id, a.owner_type, a.owner_id, a.id, 'current', a.default_currency_code
      FROM banking_providers p CROSS JOIN financial_accounts a;
  `);
  const snapshot = () => read("SELECT * FROM public.bank_accounts b JOIN public.financial_accounts a ON a.id=b.linked_finance_account_id");
  const before = await snapshot();
  assert.equal(before.length, 1);
  await assert.rejects(db.exec(facade), error => error.code === "42703" && error.message.includes("profile_id"));
  console.log("Reproduced 42703 at the profile index");
  // Model an isolated restore of the historical facade. Keep its tables, triggers,
  // policies, functions and grants together, away from the public ledger.
  await db.exec("CREATE SCHEMA retired_banking");
  const isolated = facade.replaceAll("public.", "retired_banking.")
    .replaceAll("search_path = public", "search_path = retired_banking");
  await db.exec(`
    CREATE TABLE retired_banking.profiles (LIKE public.profiles INCLUDING INDEXES);
    CREATE TABLE retired_banking.band_members (LIKE public.band_members);
    CREATE TABLE retired_banking.bands (id uuid PRIMARY KEY);
    ${isolated}
  `);
  assert.deepEqual(await snapshot(), before);
  const [rights] = await read(`SELECT
    has_schema_privilege('authenticated','retired_banking','USAGE') AS exposed,
    has_table_privilege('authenticated','public.bank_accounts','INSERT,UPDATE,DELETE') AS writable,
    to_regprocedure('public.bank_transfer(uuid,uuid,bigint)') IS NOT NULL AS leaked,
    to_regclass('retired_banking.idx_bank_accounts_profile') IS NOT NULL AS indexed`);
  assert.deepEqual(rights, { exposed: false, writable: false, leaked: false, indexed: true });
  console.log("Isolated facade replayed with unchanged canonical account, balance and permissions");
  const repair = migration("20260827180000_repair_player_banking_finance_journal.sql");
  // The original August repair assumes the facade is public. Moving just
  // the July tables leaves a dangling ALTER TABLE in a clean bootstrap.
  await assert.rejects(db.exec(repair), error =>
    error.code === "42P01" && error.message.includes("bank_transactions"));
  const archive = sql => sql.replaceAll("public.", "retired_banking.")
    .replaceAll("table_schema = 'public'", "table_schema = 'retired_banking'")
    .replaceAll("pg_catalog, public, extensions", "pg_catalog, retired_banking, extensions")
    .replaceAll("search_path TO 'public'", "search_path TO 'retired_banking'");
  const foundation = migration("20260717090000_finance_phase1_ledger.sql");
  const end = foundation.indexOf("CREATE OR REPLACE FUNCTION public.prevent_completed_financial_transaction_update");
  assert(end > 0);
  await db.exec(`
    CREATE ROLE anon;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    ALTER TABLE retired_banking.profiles ADD died_at timestamptz,
      ADD created_at timestamptz, ADD updated_at timestamptz;
    ${archive(foundation.slice(0, end))}
  `);
  for (const file of [
    "20260803134801_d44510e0-4923-424b-905a-cbecf2cdfdae.sql",
    "20260803140316_fd04bd92-7312-4615-a142-e5bf0b7b8966.sql",
  ]) await db.exec(archive(migration(file)));
  await replayTreasury(db, archive(migration("20260808070156_429de53b-327b-4cf9-9267-cdd87493aa0b.sql")));
  const wallets = () => read(`SELECT p.cash, a.current_balance_minor AS balance
    FROM retired_banking.profiles p JOIN retired_banking.financial_accounts a
      ON a.owner_id=p.id AND a.owner_type='player' AND a.is_primary ORDER BY p.cash`);
  const journals = () => read(`SELECT transaction_id, count(*) AS lines,
      sum(CASE WHEN entry_direction='credit' THEN amount_minor ELSE -amount_minor END)::bigint AS net,
      max(amount_minor) AS amount
    FROM retired_banking.financial_ledger_entries GROUP BY transaction_id ORDER BY amount`);
  await db.exec(archive(repair));
  assert.deepEqual(await wallets(), [{cash:100,balance:10000},{cash:200,balance:20000}]);
  const posted = await journals();
  assert.deepEqual(posted.map(({lines,net,amount})=>[lines,net,amount]), [[2,0,10000],[2,0,20000]]);
  await db.exec(archive(repair));
  assert.deepEqual(await journals(), posted);
  assert.deepEqual(await wallets(), [{cash:100,balance:10000},{cash:200,balance:20000}]);
  console.log("Verified balanced wallet journals and exact retry on two populated profiles");
  assert.deepEqual(await snapshot(), before);
  const [after] = await read(`SELECT
    to_regclass('retired_banking.bank_accounts_profile_opening_key_uidx') IS NOT NULL AS repaired,
    to_regclass('public.player_banking_operations') IS NOT NULL AS leaked,
    has_schema_privilege('authenticated','retired_banking','USAGE') AS exposed,
    EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid IN ('public.profiles'::regclass,
      'public.financial_accounts'::regclass) AND NOT tgisinternal) AS wallet_trigger`);
  assert.deepEqual(after, { repaired: true, leaked: false, exposed: false, wallet_trigger: false });
  const reader = "SELECT retired_banking.get_my_finance_command_center(1)";
  await assert.rejects(read(reader), error => error.code === "28000");
  for (const role of ["anon", "authenticated"]) {
    await db.exec("SET ROLE " + role);
    try {
      await assert.rejects(read(reader), error => error.code === "42501" && error.message.includes("schema"));
    } finally {
      await db.exec("RESET ROLE");
    }
  }
  console.log("August finance readers and wallet repair installed only in the isolated schema");
  await validateCurrency(db, migration("20291218245100_festival_upgrade_catalogue_v2_realign.sql"));
} finally {
  await db.close();
}
