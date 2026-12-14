const day=86400000;
export interface TrendInput {countryCode:string;genre:string;previousMultiplier:number}
export function evolveTrends(rows:readonly TrendInput[],weekStart:string){
 const start=new Date(weekStart+"T00:00:00Z");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)||!Number.isFinite(start.getTime())||start.toISOString().slice(0,10)!==weekStart||start.getUTCDay()!==1)throw new Error("Expected Monday UTC");
 const end=new Date(start.getTime()+7*day).toISOString().slice(0,10);
 const seen=new Set<string>();
 return rows.map(row=>{
  const genre=row.genre.trim().toLowerCase(),key=row.countryCode+":"+genre;
  if(!/^[A-Z]{2}$/.test(row.countryCode)||!genre||seen.has(key)||!Number.isFinite(row.previousMultiplier)||row.previousMultiplier<.5||row.previousMultiplier>1.5)throw new Error("Invalid trend input");
  seen.add(key);
  let hash=2166136261;const seed=key+":"+weekStart;
  for(let i=0;i<seed.length;i++)hash=Math.imul(hash^seed.charCodeAt(i),16777619);
  const shock=((hash>>>0)/4294967295-.5)*.16;
  const change=Math.max(-.1,Math.min(.1,(1-row.previousMultiplier)*.12+shock));
  const multiplier=Math.round(Math.max(.5,Math.min(1.5,row.previousMultiplier+change))*1000)/1000;
  return {country_code:row.countryCode,genre,effective_from:weekStart,effective_until:end,multiplier};
 });
}
