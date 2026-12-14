export interface DailyActivity {songId:string;countryCode:string;date:string;units:number;streams:number;single:boolean}
export function npcChartCandidates(rows:readonly DailyActivity[],chartDate:string){
 const end=Date.parse(chartDate+"T00:00:00Z");
 if(!Number.isFinite(end)||new Date(end).toISOString().slice(0,10)!==chartDate)throw new Error("Invalid chart date");
 const totals=new Map<string,{songId:string;countryCode:string;scope:"all"|"single";units:number;streams:number}>();
 for(const r of rows){
  const date=Date.parse(r.date+"T00:00:00Z");
  if(!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==r.date||!r.songId||! /^[A-Z]{2}$/.test(r.countryCode)||!Number.isFinite(r.units)||r.units<0||!Number.isSafeInteger(r.streams)||r.streams<0)throw new Error("Invalid chart activity");
  if(date>end||date<end-6*86400000)continue;
  for(const scope of (r.single?["all","single"]:["all"]) as ("all"|"single")[]){
   const key=JSON.stringify([r.songId,r.countryCode,scope]);
   const t=totals.get(key)??{songId:r.songId,countryCode:r.countryCode,scope,units:0,streams:0};
   t.units+=r.units;t.streams+=r.streams;totals.set(key,t);
  }
 }
 return [...totals.values()].map(t=>({...t,source:"npc" as const,combinedScore:Math.round(t.units+Math.floor(t.streams/150))}));
}
