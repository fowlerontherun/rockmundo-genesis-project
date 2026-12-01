import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: mocks }));

import { isLabelIncome, isLabelExpense, labelTransactionDirection, loadLabelFinancialHistory, transferLabelOwnerFunds } from "./labelFinance";

describe("label finance consistency", () => {
  it("classifies positive stored costs as outgoing and excludes owner funding from profit", () => {
    expect(labelTransactionDirection("marketing", 250)).toBe("out");
    expect(labelTransactionDirection("overhead", 400)).toBe("out");
    expect(labelTransactionDirection("withdrawal", -100)).toBe("out");
    expect(labelTransactionDirection("revenue", 1000)).toBe("in");
    expect(isLabelIncome("royalty_payment")).toBe(true);
    expect(isLabelIncome("deposit")).toBe(false);
    expect(isLabelExpense("upgrade")).toBe(false);
    expect(labelTransactionDirection("unclassified", 50)).toBe("unknown");
  });

  it("loads every page, including when more than 2000 records exist", async () => {
    const rows = Array.from({ length: 2250 }, (_, i) => ({ id: String(i), transaction_type: "revenue", amount: 1, description: null, created_at: "2026-12-01", related_contract_id: null }));
    const range = vi.fn(async (start: number, end: number) => ({ data: rows.slice(start, end + 1), error: null }));
    const chain = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range };
    mocks.from.mockReturnValue(chain);
    expect(await loadLabelFinancialHistory("label-id")).toHaveLength(2250);
    expect(range).toHaveBeenCalledTimes(5);
    expect(chain.order).toHaveBeenCalledWith("id", { ascending: false });
  });

  it("does not silently return a partial history on error", async () => {
    const range = vi.fn().mockResolvedValue({ data: null, error: new Error("failed") });
    mocks.from.mockReturnValue({ select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range });
    await expect(loadLabelFinancialHistory("label-id")).rejects.toThrow("failed");
  });

  it("uses the existing atomic RPC and rejects fractional legacy label amounts", async () => {
    mocks.rpc.mockResolvedValue({ data: { label_balance: 100000, personal_cash: 500 }, error: null });
    await transferLabelOwnerFunds("label-id", 100, "deposit");
    expect(mocks.rpc).toHaveBeenCalledWith("transfer_label_owner_funds", { p_label_id: "label-id", p_amount: 100, p_direction: "deposit" });
    await expect(transferLabelOwnerFunds("label-id", 0.5, "withdrawal")).rejects.toThrow("whole-dollar");
  });
});
