import {describe,it,expect} from "vitest";
import {evolveTrends} from "./trendEvolution";
const rows=[{countryCode:"GB",genre:"Rock",previousMultiplier:1},{countryCode:"AU",genre:"Rock",previousMultiplier:1.5},{countryCode:"DE",genre:"Pop",previousMultiplier:.5}];
describe("weekly regional trends",()=>{
 it("generates deterministic dated proposals",()=>{const a=evolveTrends(rows,"2026-12-14");expect(a).toEqual(evolveTrends(rows,"2026-12-14"));expect(a[0]).toMatchObject({genre:"rock",effective_from:"2026-12-14",effective_until:"2026-12-21"});});
 it("limits weekly movement and absolute demand",()=>{evolveTrends(rows,"2026-12-14").forEach((a,i)=>{expect(a.multiplier).toBeGreaterThanOrEqual(.5);expect(a.multiplier).toBeLessThanOrEqual(1.5);expect(Math.abs(a.multiplier-rows[i].previousMultiplier)).toBeLessThanOrEqual(.100001);});});
 it("rejects non-Monday starts",()=>expect(()=>evolveTrends(rows,"2026-12-15")).toThrow());
 it("rejects duplicate normalized markets",()=>expect(()=>evolveTrends([rows[0],{...rows[0],genre:" rock "}],"2026-12-14")).toThrow());
 it("does not invent unconfigured markets",()=>expect(evolveTrends([],"2026-12-14")).toEqual([]));
});
