import {describe,it,expect} from "vitest";
import {seasonalFactor,seasonalRegionalSales,type SeasonalInput} from "./seasonalDemand";
const market:SeasonalInput={date:"2026-12-14",countryCode:"GB",genre:"rock",season:"christmas",summerMonths:[6,7,8],seasonalMarketEnabled:true,trends:[]};
describe("seasonal NPC demand",()=>{
 it("boosts Christmas catalogue in December",()=>expect(seasonalFactor(market)).toBe(1.5));
 it("reduces Christmas demand out of season",()=>expect(seasonalFactor({...market,date:"2026-07-01"})).toBe(.25));
 it("supports southern hemisphere summer",()=>expect(seasonalFactor({...market,countryCode:"AU",season:"summer",summerMonths:[12,1,2]})).toBe(1.25));
 it("caps combined trend boosts",()=>expect(seasonalFactor({...market,trends:[{countryCode:"GB",genre:"rock",multiplier:1.5}]})).toBe(1.5));
 it("does not assume all countries celebrate a season",()=>expect(seasonalFactor({...market,seasonalMarketEnabled:false})).toBe(1));
 it("preserves zero demand",()=>expect(seasonalRegionalSales({fans:1000,popularity:1,quality:100,ageDays:0,retired:false,kind:"single",demandMultiplier:0},market)).toEqual({unitsSold:0,streams:0}));
});
