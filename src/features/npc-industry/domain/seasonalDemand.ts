import {regionalSales,type SalesInput} from "./regionalSales";
export type Season="christmas"|"summer"|"halloween"|"none";
export interface MarketTrend {countryCode:string;genre:string;multiplier:number}
export interface SeasonalInput {date:string;countryCode:string;genre:string;season:Season;summerMonths:readonly number[];seasonalMarketEnabled:boolean;trends:readonly MarketTrend[]}
export function seasonalFactor(input:SeasonalInput){
 const d=new Date(input.date+"T00:00:00Z");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.date)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==input.date||! /^[A-Z]{2}$/.test(input.countryCode)||!input.summerMonths.every(m=>Number.isInteger(m)&&m>=1&&m<=12)||!["christmas","summer","halloween","none"].includes(input.season))throw new Error("Invalid market season");
 const matches=input.trends.filter(t=>t.countryCode===input.countryCode&&t.genre.trim().toLowerCase()===input.genre.trim().toLowerCase());
 if(matches.length>1||matches.some(t=>!Number.isFinite(t.multiplier)||t.multiplier<.5||t.multiplier>1.5))throw new Error("Invalid market trend");
 const month=d.getUTCMonth()+1;
 let seasonal=1;
 if(input.seasonalMarketEnabled){
  if(input.season==="christmas")seasonal=month===12?1.5:month===11?1.15:.25;
  if(input.season==="halloween")seasonal=month===10?1.5:.4;
  if(input.season==="summer")seasonal=input.summerMonths.includes(month)?1.25:.8;
 }
 return Math.min(1.5,seasonal*(matches[0]?.multiplier??1));
}
/** Apply bounded market effects before rounding and caps, without changing base model. */
export function seasonalRegionalSales(sales:SalesInput,market:SeasonalInput){
 const factor=seasonalFactor(market);
 // Validate the original input even when the factor is zero.
 regionalSales(sales);
 return regionalSales({...sales,fans:Math.min(Number.MAX_SAFE_INTEGER,Math.floor(sales.fans*factor))});
}
