import { describe, expect, it } from "vitest";
import { festivalFeeInput, parseFestivalCapacity, parseFestivalFee } from "./festivalOwnerInputs";

describe("festival owner financial input", () => {
  it("preserves the exact valid fee in minor units", () => {
    expect(parseFestivalFee("19.99")).toBe(1999);
    expect(parseFestivalFee("0")).toBe(0);
  });
  it("rejects invalid fees instead of submitting a previous amount", () => {
    for (const value of ["", "-1", "1.234", "abc", "Infinity"]) expect(parseFestivalFee(value)).toBeNull();
  });
  it("rejects fractional and over-capacity tickets instead of silently clamping", () => {
    expect(parseFestivalCapacity("100", 100)).toBe(100);
    for (const value of ["", "101", "1.5", "-1"]) expect(parseFestivalCapacity(value, 100)).toBeNull();
  });
});

it("round-trips every cent at the precision boundary without rounding an unsafe amount down", () => {
  expect(parseFestivalFee("70368744177664.01")).toBe(7036874417766401);
  expect(parseFestivalFee("90071992547409.90")).toBe(9007199254740990);
  expect(parseFestivalFee("90071992547409.92")).toBeNull();
  for (const amount of [0, 1, 10, 101, 1999, 7036874417766401, Number.MAX_SAFE_INTEGER]) {
    expect(parseFestivalFee(festivalFeeInput(amount))).toBe(amount);
  }
  expect(festivalFeeInput(-1)).toBe("");
});
