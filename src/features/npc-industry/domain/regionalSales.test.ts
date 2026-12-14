import {describe,it,expect} from "vitest";
import {regionalSales} from "./regionalSales";
const input={fans:100000,popularity:.8,quality:80,ageDays:0,retired:false,kind:"single" as const,demandMultiplier:1};
describe("NPC regional demand",()=>{
 it("decays over time",()=>expect(regionalSales({...input,ageDays:90}).unitsSold).toBeLessThan(regionalSales(input).unitsSold));
 it("retains catalogue demand",()=>expect(regionalSales({...input,ageDays:1000,retired:true}).streams).toBeGreaterThan(0));
 it("does not create sales without fans or demand",()=>{expect(regionalSales({...input,fans:0})).toEqual({unitsSold:0,streams:0});expect(regionalSales({...input,demandMultiplier:0})).toEqual({unitsSold:0,streams:0});});
 it("respects regional popularity",()=>expect(regionalSales({...input,popularity:.1}).streams).toBeLessThan(regionalSales(input).streams));
 it("bounds extreme inputs",()=>{const a=regionalSales({...input,fans:Number.MAX_SAFE_INTEGER});expect(a.unitsSold).toBeLessThanOrEqual(1000000);expect(a.streams).toBeLessThanOrEqual(10000000);});
 it("rejects invalid demand",()=>expect(()=>regionalSales({...input,ageDays:-1})).toThrow());
});
