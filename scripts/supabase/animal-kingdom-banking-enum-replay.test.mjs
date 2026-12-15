import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
const sql=readFileSync(new URL("../../supabase/migrations/20260719120000_finance_phase7_banking_credit.sql",import.meta.url),"utf8");
test("banking integrity view is safe when the loan category is added in the same migration",()=>{
  assert.match(sql,/ALTER TYPE public\.financial_transaction_category ADD VALUE IF NOT EXISTS 'loan_disbursement';/);
  const view=sql.split("CREATE OR REPLACE VIEW public.loan_integrity_issues AS")[1]?.split(";")[0];
  assert.ok(view);
  assert.match(view,/t\.transaction_category::text<>'loan_disbursement' OR COALESCE\(\(t\.metadata->>'taxable'\)::boolean,true\)/);
  assert.doesNotMatch(view,/t\.transaction_category\s*<>\s*'loan_disbursement'/);
  assert.match(view,/loan_principal_without_disbursement_transaction/);
  assert.match(view,/provider_exposure_mismatch/);
});
