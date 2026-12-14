/** Simulated demand preview, not actual player chart units or revenue. */
export interface SalesInput {
 fans:number; popularity:number; quality:number; ageDays:number;
 retired:boolean; kind:"single"|"album"; demandMultiplier:number;
}
export function regionalSales(input:SalesInput){
 const {fans,popularity,quality,ageDays,retired,kind,demandMultiplier}=input;
 if(!Number.isSafeInteger(fans)||fans<0||!Number.isSafeInteger(ageDays)||ageDays<0||
 !Number.isFinite(popularity)||popularity<0||popularity>1||
 !Number.isFinite(quality)||quality<0||quality>100||
 !Number.isFinite(demandMultiplier)||demandMultiplier<0||demandMultiplier>1||
 !["single","album"].includes(kind))throw new Error("Invalid regional demand");
 const catalogueFloor=.025;
 const decay=catalogueFloor+(1-catalogueFloor)*Math.pow(.5,ageDays/21);
 const demand=fans*popularity*(.2+.8*quality/100)*decay*(retired?.55:1)*demandMultiplier;
 return {unitsSold:Math.min(1000000,Math.floor(demand*(kind==="album"?.008:.015))),streams:Math.min(10000000,Math.floor(demand*(kind==="album"?.2:.12)))};
}
