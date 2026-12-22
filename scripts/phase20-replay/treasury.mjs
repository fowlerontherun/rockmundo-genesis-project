import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// The legacy RPC reads the primary treasury before discovering the bank
// currency. Keep the August reader's currency and lock eligibility rules
// consistent through preview and confirmation, only inside this lab.
export async function replayTreasury(db, sql) {
  const actor = randomUUID(),
    other = randomUUID(),
    band = randomUUID();
  const euro = randomUUID(),
    dollar = randomUUID();
  await db.exec(`
    ALTER TABLE retired_banking.bands ADD band_balance bigint;
    ALTER TABLE retired_banking.band_members ADD member_status text;
    CREATE FUNCTION retired_banking.current_profile_id() RETURNS uuid LANGUAGE sql
      AS 'SELECT current_setting(''lab.character'')::uuid';
    ${sql}
  `);
  await db.query("SELECT set_config('lab.character',$1,false)", [actor]);
  await db.query(
    "INSERT INTO retired_banking.profiles(id,cash) VALUES ($1,100),($2,200)",
    [actor, other],
  );
  await db.query("INSERT INTO retired_banking.bands VALUES ($1,50)", [band]);
  await db.query(
    "INSERT INTO retired_banking.band_members VALUES ($1,$2,'active')",
    [band, actor],
  );
  await db.query(
    `INSERT INTO retired_banking.bank_accounts(id,profile_id,account_type,currency_code,balance_minor)
    VALUES ($1,$3,'current','EUR',12345), ($2,$3,'current','USD',6789)`,
    [euro, dollar, actor],
  );
  await db.query(
    "INSERT INTO retired_banking.band_treasuries(band_id,currency_code,balance_minor) VALUES ($1,'USD',5000)",
    [band],
  );
  const call = async (fn, account, suffix = "") =>
    (
      await db.query(
        "SELECT retired_banking." +
          fn +
          "($1,'bank',$2,234" +
          suffix +
          ") AS result",
        [band, account],
      )
    ).rows[0].result;
  const preview = (id) => call("preview_my_band_funding", id);
  const confirm = (id) => call("fund_my_band", id, ",NULL,'lab-payment'");
  const sources = (
    await db.query(
      "SELECT retired_banking.get_my_band_funding_sources($1) AS data",
      [band],
    )
  ).rows[0].data.sources;
  assert.equal(
    sources.find((s) => s.sourceAccountId === euro).ineligibleReason,
    "currency_mismatch",
  );
  const wrong = await preview(euro);
  assert.equal(wrong.currencyCode, "EUR");
  assert.equal(wrong.treasuryBalanceMinor, 5000);
  const guard = `
    IF p_source_kind = 'bank' AND NOT EXISTS (
      SELECT 1 FROM retired_banking.bank_accounts a
      WHERE a.id=p_source_account_id AND a.profile_id=v_profile AND a.status='active'
        AND (a.locked_until IS NULL OR a.locked_until <= now())
        AND a.currency_code=COALESCE((SELECT t.currency_code FROM retired_banking.band_treasuries t
          WHERE t.band_id=p_band_id ORDER BY t.is_primary DESC LIMIT 1),'USD')
    ) THEN RAISE EXCEPTION 'source_ineligible'; END IF;
  `;
  for (const name of ["preview_my_band_funding", "fund_my_band"]) {
    const start = sql.indexOf(
      "CREATE OR REPLACE FUNCTION retired_banking." + name + "(",
    );
    const end = sql.indexOf("END; $$;", start);
    assert(start >= 0 && end > start);
    const definition = sql.slice(start, end + 8);
    const anchor = "IF p_source_kind = 'wallet' THEN";
    assert(definition.includes(anchor));
    await db.exec(definition.replace(anchor, () => guard + anchor));
  }
  await assert.rejects(preview(euro), /source_ineligible/);
  await assert.rejects(confirm(euro), /source_ineligible/);
  const valid = await preview(dollar);
  assert.equal(valid.resultingSourceBalanceMinor, 6555);
  assert.equal(valid.resultingTreasuryBalanceMinor, 5234);
  await db.query(
    "UPDATE retired_banking.bank_accounts SET locked_until=now()+interval '1 day' WHERE id=$1",
    [dollar],
  );
  await assert.rejects(confirm(dollar), /source_ineligible/);
  await db.query(
    "UPDATE retired_banking.bank_accounts SET locked_until=NULL WHERE id=$1",
    [dollar],
  );
  assert.equal((await confirm(dollar)).newBandTreasuryBalanceMinor, 5234);
  assert.equal((await confirm(dollar)).idempotent, true);
  await db.query("SELECT set_config('lab.character',$1,false)", [other]);
  await assert.rejects(preview(dollar), /not_band_member/);
  await assert.rejects(confirm(dollar), /not_band_member/);
  const result = await db.query(
    `SELECT
    (SELECT balance_minor FROM retired_banking.bank_accounts WHERE id=$1) AS eur,
    (SELECT balance_minor FROM retired_banking.bank_accounts WHERE id=$2) AS usd,
    (SELECT balance_minor FROM retired_banking.band_treasuries WHERE band_id=$3) AS treasury,
    (SELECT count(*) FROM retired_banking.band_treasury_transactions) AS entries,
    to_regclass('public.band_treasuries') IS NULL AS isolated`,
    [euro, dollar, band],
  );
  assert.deepEqual(result.rows, [
    { eur: 12345, usd: 6555, treasury: 5234, entries: 1, isolated: true },
  ]);
  console.log(
    "Verified August treasury isolation, currency mismatch, lock, minor units, duplicate and nonmember denial",
  );
}
