export interface MarketDemand { countryCode:string; humanEvents:number; targetEvents:number; spareCapacity:number }
/** Allocate a single global budget, never multiply it by the number of markets. */
export function allocateRegionalBudget(budget:number, markets:readonly MarketDemand[]):Record<string,number>{
 if(!Number.isSafeInteger(budget)||budget<0) throw new Error("Invalid budget");
 const seen=new Set<string>();
 const rows=markets.map(m=>{
  if(!/^[A-Z]{2}$/.test(m.countryCode)||seen.has(m.countryCode)||![m.humanEvents,m.targetEvents,m.spareCapacity].every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error("Invalid market");
  seen.add(m.countryCode);
  return {code:m.countryCode,limit:Math.min(m.spareCapacity,Math.max(0,m.targetEvents-m.humanEvents)),allocated:0};
 }).sort((a,b)=>a.code.localeCompare(b.code));
 let remaining=budget;
 while(remaining>0){
  const available=rows.filter(m=>m.allocated<m.limit);
  if(!available.length)break;
  available.sort((a,b)=>(b.limit-b.allocated)-(a.limit-a.allocated)||a.code.localeCompare(b.code));
  const top=available[0];
  // Allocate in batches down to the next-largest unmet demand.
  const next=available[1];
  const batch=Math.min(remaining,top.limit-top.allocated,Math.max(1,next?(top.limit-top.allocated)-(next.limit-next.allocated):remaining));
  top.allocated+=batch;remaining-=batch;
 }
 return Object.fromEntries(rows.map(m=>[m.code,m.allocated]));
}
export type CareerPhase="resting"|"writing"|"recording"|"promoting"|"touring";
const day=86400000;
const next:Record<CareerPhase,CareerPhase>={resting:"writing",writing:"recording",recording:"promoting",promoting:"touring",touring:"resting"};
const duration:Record<CareerPhase,number>={resting:14,writing:21,recording:14,promoting:21,touring:28};
/** One transition per invocation; never advance while a committed activity is outstanding. */
export function advanceCareer(state:{phase:CareerPhase;nextTransitionAt:number;enabled:boolean;rightsStatus:string;outstandingCommitments:number},now:number){
 if(!Number.isFinite(now)||!Number.isFinite(state.nextTransitionAt)||!Number.isSafeInteger(state.outstandingCommitments)||state.outstandingCommitments<0)throw new Error("Invalid career input");
 if(!state.enabled||state.rightsStatus!=="approved"||state.outstandingCommitments>0||now<state.nextTransitionAt)return state;
 const phase=next[state.phase];
 return {...state,phase,nextTransitionAt:now+duration[phase]*day};
}
