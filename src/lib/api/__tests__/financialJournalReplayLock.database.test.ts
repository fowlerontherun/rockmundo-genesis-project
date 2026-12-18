import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migrations = [
  "20260719200000_finance_phase7_4_banking_integration.sql",
  "20260720103000_finance_phase8b3_mortgage_accounting_kernel.sql",
  "20260720120000_finance_phase8b4_mortgage_band_funding.sql"
];

describe("Financial journal migration replay locking", () => {
  it.each(migrations)("locks only actual financial account rows in %s", (filename) => {
    const sql = readFileSync("supabase/migrations/" + filename, "utf8");
    expect(sql).toContain("SELECT DISTINCT (value->>'account_id')::uuid id FROM jsonb_array_elements(p_entries)");
    expect(sql).toContain("ON e.id=fa.id ORDER BY fa.id FOR UPDATE OF fa;");
    expect(sql).not.toContain("ORDER BY fa.id FOR UPDATE;");
  });
});
