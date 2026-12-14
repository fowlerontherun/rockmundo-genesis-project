/** Replacement proposals only. Never writes to the catalogue or creates player accounts. */
export interface RosterArtist {
 artistKey:string; displayName:string; genre:string; homeCountryCode:string|null;
 enabled:boolean; retiredAt:number|null; replacementFor?:string|null;
}
export interface EmergingArtist {
 artistKey:string; displayName:string; genre:string; homeCountryCode:string|null;
 replacementFor:string; identityType:"fictional"; rightsStatus:"pending"; enabled:false;
 fame:number; currentSkill:number; maxSkill:number; careerStartedAt:number;
 maxCareerDays:number; tourFrequencyDays:number;
}
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;}
export function planEmergingArtists(roster:readonly RosterArtist[],now:number,target=200,maxBatch=5):EmergingArtist[]{
 if(!Number.isFinite(now)||!Number.isSafeInteger(target)||target<0||target>200||!Number.isSafeInteger(maxBatch)||maxBatch<0||maxBatch>20)throw new Error("Invalid replacement policy");
 const keys=new Set(roster.map(a=>a.artistKey));
 if(keys.size!==roster.length)throw new Error("Duplicate roster identity");
 // Pending/disabled nonretired artists reserve places so review queues do not overfill the roster.
 const occupied=roster.filter(a=>a.retiredAt===null).length;
 const replaced=new Set(roster.flatMap(a=>a.replacementFor?[a.replacementFor]:[]));
 const names=new Set(roster.map(a=>a.displayName.trim().toLowerCase()));
 const eligible=roster.filter(a=>a.retiredAt!==null&&a.retiredAt<=now&&!replaced.has(a.artistKey)).sort((a,b)=>(a.retiredAt!-b.retiredAt!)||a.artistKey.localeCompare(b.artistKey));
 const out:EmergingArtist[]=[];
 const limit=Math.min(maxBatch,Math.max(0,target-occupied));
 for(const a of eligible){
  if(out.length>=limit)break;
  const artistKey="replacement:"+a.artistKey;
  if(keys.has(artistKey))continue;
  const h=hash(artistKey);
  const first=["Amber","Velvet","Static","Northern","Silver","Neon","Midnight","Copper"];
  const last=["Signals","Harbour","Echoes","Parade","Current","Frames","Horizon","Circuit"];
  const stem=first[h%first.length]+" "+last[(h>>>8)%last.length];
  let displayName=stem;
  for(let i=2;names.has(displayName.toLowerCase());i++)displayName=stem+" "+i;
  names.add(displayName.toLowerCase());keys.add(artistKey);
  const maxSkill=40+(h%41);
  out.push({artistKey,displayName,genre:a.genre,homeCountryCode:a.homeCountryCode,replacementFor:a.artistKey,identityType:"fictional",rightsStatus:"pending",enabled:false,fame:10+(h%41),currentSkill:10+(h%21),maxSkill,careerStartedAt:now,maxCareerDays:(5+(h%41))*365,tourFrequencyDays:90+(h%181)});
 }
 return out;
}
