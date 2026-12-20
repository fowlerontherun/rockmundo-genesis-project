import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const migration = (name) => readFileSync(
  new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8',
);
const ledger = migration('20260717090000_finance_phase1_ledger.sql');
const mortgage = migration('20260720120000_finance_phase8b4_mortgage_band_funding.sql');

test('mortgage replay preserves only legacy system balance exceptions', async () => {
  const legacySchema = ledger.slice(0, ledger.indexOf('CREATE UNIQUE INDEX'));
  const transitionStart = mortgage.indexOf('ALTER TABLE public.financial_accounts ADD COLUMN');
  const transitionEnd = mortgage.indexOf('ALTER TABLE public.banking_provider_financial_accounts');
  assert.ok(transitionStart >= 0 && transitionEnd > transitionStart);

  const db = new PGlite();
  try {
    await db.exec(legacySchema);
    // Earlier journal versions were allowed to debit system-owned accounts
    // beyond their balances. The migration must accept both legacy cases.
    await db.exec(`
      INSERT INTO public.financial_accounts
        (owner_type, owner_id, account_name, current_balance_minor, reserved_balance_minor)
      VALUES
        ('system', NULL, 'legacy negative', -100, 0),
        ('system', NULL, 'legacy excess reserve', 20, 25),
        ('system', NULL, 'normal system', 50, 20),
        ('player', '00000000-0000-0000-0000-000000000001', 'player', 50, 20),
        ('band', '00000000-0000-0000-0000-000000000002', 'band', 50, 20);
    `);
    await db.exec(mortgage.slice(transitionStart, transitionEnd));

    const { rows } = await db.query(`
      SELECT account_name, current_balance_minor::int AS balance,
             reserved_balance_minor::int AS reserved, allow_negative_balance AS allowed
      FROM public.financial_accounts ORDER BY account_name
    `);
    assert.deepEqual(rows, [
      { account_name: 'band', balance: 50, reserved: 20, allowed: false },
      { account_name: 'legacy excess reserve', balance: 20, reserved: 25, allowed: true },
      { account_name: 'legacy negative', balance: -100, reserved: 0, allowed: true },
      { account_name: 'normal system', balance: 50, reserved: 20, allowed: false },
      { account_name: 'player', balance: 50, reserved: 20, allowed: false },
    ]);
    const balanceCheck = { code: '23514', constraint: 'financial_accounts_balances_nonnegative' };
    await assert.rejects(db.query(`
      UPDATE public.financial_accounts SET current_balance_minor = -1
      WHERE account_name = 'player'
    `), balanceCheck);
    await assert.rejects(db.query(`
      UPDATE public.financial_accounts SET reserved_balance_minor = 51
      WHERE account_name = 'band'
    `), balanceCheck);
    await assert.rejects(db.query(`
      UPDATE public.financial_accounts SET reserved_balance_minor = -1
      WHERE account_name = 'legacy negative'
    `), balanceCheck);
    await assert.rejects(db.query(`
      INSERT INTO public.financial_accounts (owner_type, account_name, current_balance_minor)
      VALUES ('system', 'new system', -1)
    `), balanceCheck);
  } finally {
    await db.close();
  }
});
