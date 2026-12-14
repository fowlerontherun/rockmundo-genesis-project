export interface FatigueEvent {id:string;endsAt:string;durationMinutes:number;travelHours:number}
export interface FatigueInput {asOf:string;careerFraction:number;events:readonly FatigueEvent[]}
/** Reconstruct fatigue from completed, non-overlapping activity. No mutable counter to double-increment. */
export function npcFatigue(i:FatigueInput){
 const end=Date.parse(i.asOf);
 if(!Number.isFinite(end)||!Number.isFinite(i.careerFraction)||i.careerFraction<0||i.careerFraction>1)throw new Error("Invalid recovery input");
 const ageFactor=1+.75*i.careerFraction;
 const recoveryPerHour=.012/ageFactor;
 const events=i.events.map(e=>({...e,time:Date.parse(e.endsAt)})).sort((a,b)=>a.time-b.time);
 const seen=new Set<string>();
 let fatigue=0,last=events[0]?.time??end;
 for(const e of events){
  if(!e.id||seen.has(e.id)||!Number.isFinite(e.time)||e.time>end||!Number.isFinite(e.durationMinutes)||e.durationMinutes<=0||e.durationMinutes>480||!Number.isFinite(e.travelHours)||e.travelHours<0||e.travelHours>48)throw new Error("Invalid fatigue event");
  seen.add(e.id);
  fatigue=Math.max(0,fatigue-(e.time-last)/3600000*recoveryPerHour);
  fatigue=Math.min(1,fatigue+(.12+e.durationMinutes/120*.10+e.travelHours*.012)*ageFactor);
  last=e.time;
 }
 fatigue=Math.max(0,fatigue-(end-last)/3600000*recoveryPerHour);
 return {fatigue,readyForGig:fatigue<=.55,recoveryHours:Math.ceil(Math.max(0,fatigue-.55)/recoveryPerHour)};
}
