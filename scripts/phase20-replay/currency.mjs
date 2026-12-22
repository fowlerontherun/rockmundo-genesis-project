import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Compile the actual upgrade projection in the disposable database. Stub only
// its unrelated catalogue, identity and licence dependencies.
export async function validateCurrency(db, catalogue) {
  const definition = catalogue.match(/CREATE OR REPLACE FUNCTION public\.get_festival_company_upgrades\([\s\S]*?END\$\$;/)?.[0];
  assert(definition?.includes("'currencyCode','GBP'"));
  await db.exec(`
    CREATE TABLE public.festival_companies(id uuid PRIMARY KEY, company_id uuid, upgrade_version int);
    CREATE TABLE public.festival_upgrade_catalogue_versions(version int,status text,retired_at timestamptz);
    CREATE TABLE public.festival_upgrade_categories(key text, display_order int,active boolean);
    CREATE FUNCTION public._festival_upgrade_actor() RETURNS uuid LANGUAGE sql AS 'SELECT null::uuid';
    CREATE FUNCTION public._festival_upgrade_authorised(uuid,uuid) RETURNS boolean LANGUAGE sql
      AS 'SELECT $1 = current_setting(''lab.allowed'')::uuid';
    CREATE FUNCTION public._festival_upgrade_purchase_window(uuid,timestamptz) RETURNS jsonb LANGUAGE sql AS 'SELECT null::jsonb';
    CREATE FUNCTION public._festival_upgrade_category_json(uuid,text,int) RETURNS jsonb LANGUAGE sql AS 'SELECT null::jsonb';
    CREATE FUNCTION public.get_festival_licence_progress(uuid) RETURNS jsonb LANGUAGE sql AS 'SELECT null::jsonb';
    ${definition}
  `);
  const id = randomUUID();
  const company = randomUUID();
  await db.query("INSERT INTO festival_companies VALUES ($1,$2,1)", [id, company]);
  await db.query("SELECT set_config('lab.allowed',$1,false)", [id]);
  await db.query(`INSERT INTO financial_accounts VALUES
    (gen_random_uuid(),'company',$1,'EUR',true,12345),
    (gen_random_uuid(),'company',$1,'USD',false,99999)`, [company]);
  const state = async () => (await db.query("SELECT public.get_festival_company_upgrades($1) AS data", [id])).rows[0].data;
  const original = await state();
  assert.equal(original.currencyCode, "GBP");
  assert.equal(original.availableBalanceMinor, 12345);
  // Isolated proposal. Use the same primary account as the projected balance.
  // Missing or invalid codes yield null, which the application parser rejects.
  const projection = `(SELECT default_currency_code FROM public.financial_accounts
    WHERE owner_type='company' AND owner_id=fc.company_id AND is_primary
      AND default_currency_code ~ '^[A-Z]{3}$')`;
  await db.exec(definition.replace("'currencyCode','GBP'", () => "'currencyCode'," + projection));
  for (const code of ["EUR", "USD", "GBP", "bad", ""]) {
    await db.query("UPDATE financial_accounts SET default_currency_code=$1 WHERE owner_id=$2 AND is_primary", [code, company]);
    assert.deepEqual(await state(), { ...original, currencyCode: /^[A-Z]{3}$/.test(code) ? code : null });
  }
  await db.query("DELETE FROM financial_accounts WHERE owner_id=$1 AND is_primary", [company]);
  assert.equal((await state()).currencyCode, null);
  await db.query("SELECT set_config('lab.allowed',$1,false)", [randomUUID()]);
  await assert.rejects(state(), /FESTIVAL_UPGRADE_ACCESS_DENIED/);
  console.log("Verified upgrade currency, unchanged minor units, missing-account handling and denial branch");
}
