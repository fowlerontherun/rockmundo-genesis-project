export interface ReleaseDay {releaseId:string;countryCode:string;date:string;unitsSold:number;streams:number;kind:"single"|"album";tracks:readonly {trackId:string;position:number}[]}
export interface CountryMapping {countryCode:string;country:string}
/** Album sales are divided across tracks, not duplicated. Integer streams are conserved. */
export function allocateChartTracks(rows:readonly ReleaseDay[],mappings:readonly CountryMapping[]){
 const countries=new Map<string,string>();
 for(const m of mappings){
  if(!/^[A-Z]{2}$/.test(m.countryCode)||!m.country.trim()||countries.has(m.countryCode))throw new Error("Invalid country mapping");
  countries.set(m.countryCode,m.country);
 }
 const seen=new Set<string>();
 return rows.flatMap(r=>{
  const key=JSON.stringify([r.releaseId,r.countryCode,r.date]);
  const date=Date.parse(r.date+"T00:00:00Z");
  if(!r.releaseId||seen.has(key)||!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==r.date||!Number.isSafeInteger(r.unitsSold)||r.unitsSold<0||!Number.isSafeInteger(r.streams)||r.streams<0||!["single","album"].includes(r.kind))throw new Error("Invalid or duplicate release day");
  seen.add(key);
  const country=countries.get(r.countryCode);
  if(!country)throw new Error("Unmapped NPC country: "+r.countryCode);
  const tracks=[...r.tracks].sort((a,b)=>a.position-b.position);
  const n=tracks.length;
  if((r.kind==="single"&&n!==1)||(r.kind==="album"&&(n<8||n>12))||new Set(tracks.map(t=>t.trackId)).size!==n||tracks.some((t,i)=>!t.trackId||t.position!==i+1))throw new Error("Invalid tracklist");
  return tracks.map((t,i)=>({songId:t.trackId,source:"npc" as const,country,countryCode:r.countryCode,date:r.date,units:r.unitsSold/n,streams:Math.floor(r.streams/n)+(i<r.streams%n?1:0),single:r.kind==="single"}));
 });
}
