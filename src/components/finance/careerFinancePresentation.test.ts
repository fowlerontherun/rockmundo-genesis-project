import { describe, expect, it } from "vitest";
import { primaryCurrencyLedger } from "./careerFinancePresentation";
describe("career finance presentation", () => {
  it("never combines distinct ledger currencies in the primary currency chart", () => {
    const rows = [{month:"2026-11",currencyCode:"GBP",income:125,expenses:50},{month:"2026-11",currencyCode:"USD",income:900,expenses:10},{month:"2026-12",currencyCode:"GBP",income:0,expenses:0}];
    expect(primaryCurrencyLedger(rows,"GBP")).toEqual([rows[0],rows[2]]);
    expect(primaryCurrencyLedger(rows,"USD")).toEqual([rows[1]]);
    expect(rows).toHaveLength(3);
  });
  it("keeps unknown and empty currencies out rather than relabelling them", () => {
    expect(primaryCurrencyLedger([{currencyCode:"",income:12}],"GBP")).toEqual([]);
    expect(primaryCurrencyLedger([],"GBP")).toEqual([]);
  });
});
