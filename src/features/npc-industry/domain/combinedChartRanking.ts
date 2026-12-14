export interface Candidate {id:string;source:"player"|"npc";country:string;scope:"all"|"single";chartDate:string;streams:number;combinedScore:number}
export function rankCombinedChart(candidates:readonly Candidate[],edition:{country:string;scope:"all"|"single";chartDate:string;metric:"streaming"|"combined"},limit=100){
 if(!Number.isInteger(limit)||limit<1||limit>100)throw new Error("Invalid chart limit");
 const seen=new Set<string>();
 const selected=candidates.filter(c=>c.country===edition.country&&c.scope===edition.scope&&c.chartDate===edition.chartDate);
 for(const c of selected){
  const key=JSON.stringify([c.source,c.id]);
  if(!c.id||!["player","npc"].includes(c.source)||seen.has(key)||!Number.isSafeInteger(c.streams)||c.streams<0||!Number.isSafeInteger(c.combinedScore)||c.combinedScore<0)throw new Error("Invalid chart candidate");
  seen.add(key);
 }
 const metric=(c:Candidate)=>edition.metric==="combined"?c.combinedScore:c.streams;
 return selected.filter(c=>metric(c)>0).sort((a,b)=>metric(b)-metric(a)||(a.id<b.id?-1:a.id>b.id?1:0)||(a.source<b.source?-1:a.source>b.source?1:0)).slice(0,limit).map((c,i)=>({...c,rank:i+1,eligibleForPlayerRewards:c.source==="player"}));
}
