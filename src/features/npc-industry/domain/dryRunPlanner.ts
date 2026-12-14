import { planIndustryActivity, type IndustryPolicy, type IndustryActivity } from "./activityPolicy";
import { careerLimitsAt, type CareerLimits } from "./careerLimits";
const day=86400000;
const kinds=["tours","albums","singles","gigs"] as const;
type Kind=typeof kinds[number];
type Career="resting"|"writing"|"recording"|"promoting"|"touring";
export interface Candidate extends CareerLimits {id:string; enabled:boolean; rightsStatus:string; career:Career; nextActivityAt:number|null}
export interface Plan {artistId:string; kind:Kind; scheduledAt:number; key:string}
export interface Snapshot {capturedAt:number; active24h:number; active7d:number; active30d:number; verified:boolean}
const compatible:Record<Kind,readonly Career[]>={tours:["promoting","touring"],albums:["recording"],singles:["recording","promoting"],gigs:["promoting","touring"]};
/** Preview only: does not reserve venues, issue releases or write to storage. */
export function dryRunPlanner(input:{now:number; weekStart:number; snapshot:Snapshot; artists:readonly Candidate[]; existing:readonly Plan[]; policy?:IndustryPolicy}):{plans:Plan[]; reason:string|null} {
 const {now,weekStart,snapshot,artists,existing,policy}=input;
 if (![now,weekStart,snapshot.capturedAt].every(Number.isFinite)||now<weekStart||now>=weekStart+7*day) throw new Error("Invalid planning window");
 if (!snapshot.verified||snapshot.capturedAt>now||now-snapshot.capturedAt>day) return {plans:[],reason:"Unverified or stale telemetry"};
 if (![snapshot.active24h,snapshot.active7d,snapshot.active30d].every(x=>Number.isSafeInteger(x)&&x>=0)||snapshot.active24h>snapshot.active7d||snapshot.active7d>snapshot.active30d) throw new Error("Invalid telemetry");
 const used=new Set(existing.filter(p=>p.scheduledAt>=weekStart&&p.scheduledAt<weekStart+7*day).map(p=>p.artistId));
 const committed:Record<IndustryActivity,number>={gigs:0,singles:0,tours:0,albums:0};
 for(const p of existing) if(p.scheduledAt>=weekStart&&p.scheduledAt<weekStart+7*day) committed[p.kind]++;
 const budget=planIndustryActivity(Math.max(snapshot.active24h,Math.ceil(snapshot.active7d/7)),committed,policy);
 const plans:Plan[]=[];
 const ordered=[...artists].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 for(const kind of kinds){
   for(const artist of ordered){
     if(budget[kind]<=0) break;
     if(!artist.enabled||artist.rightsStatus!=="approved"||used.has(artist.id)||!compatible[kind].includes(artist.career)) continue;
     const earliest=Math.max(now,artist.nextActivityAt??now);
     const scheduledAt=Math.max(earliest,weekStart+(plans.length%7)*day);
     if(!Number.isFinite(scheduledAt)||scheduledAt>=weekStart+7*day) continue;
     const limits=careerLimitsAt(artist,scheduledAt);
     if(!limits.canPlan||(kind==="tours"&&!limits.canTour)) continue;
     plans.push({artistId:artist.id,kind,scheduledAt,key:`npc:${weekStart}:${artist.id}:${kind}`});
     used.add(artist.id);budget[kind]--;
   }
 }
 return {plans,reason:null};
}
