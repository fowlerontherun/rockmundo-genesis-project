import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatCompanyMoney } from "@/lib/companyFinancePresentation";

const source = readFileSync("src/hooks/useCompanies.ts", "utf8");
const start = source.indexOf("export const useCreateCompany = () => {");
const end = source.indexOf("\nexport const useUpdateCompany = () => {", start);
const block = source.slice(start, end);

describe("useCreateCompany authority boundary", () => {
  it("uses the authoritative company founding API", () => {
    expect(source).toContain('import { foundCompany } from "@/lib/api/companyFounding";');
    expect(block).toContain("await foundCompany({");
  });

  it("contains no browser-side founding writes", () => {
    expect(block).not.toContain('.from("profiles")');
    // A post-RPC read is allowed; the browser must never create or mutate the company.
    expect(block).toContain('await supabase.from("companies").select("*").eq("id", result.companyId).single()');
    expect(block).not.toMatch(/\.from\("companies"\)[\s\S]*?\.(?:insert|update|upsert|delete)\(/);
    expect(block).not.toContain('from("company_transactions")');
    expect(block).not.toContain('from("company_shareholders")');
    expect(block).not.toContain("refund");
  });

  it("keeps festival founding on its dedicated secure flow", () => {
    expect(block).toContain('input.company_type === "festival"');
    expect(block).toContain("secure VIP festival RPC");
  });

  it("formats owner-funded starting capital with the shared game currency", () => {
    expect(block).toContain("formatCompanyMoney(Number(data.balance))");
    expect(formatCompanyMoney(1234.5)).toBe("$1,234.50");
  });
});
