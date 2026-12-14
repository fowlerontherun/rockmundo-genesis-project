import {careerLimitsAt,type CareerLimits} from "./careerLimits";
import {selectNpcGig,type GigMarket,type VenueSlot} from "./gigSelection";
import {npcFatigue,type FatigueEvent} from "./fatigue";
const H=3600000,D=24*H;
export interface TourInput {artist:CareerLimits;fame:number;now:string;originCity:string;markets:readonly GigMarket[];slots:readonly VenueSlot[];travel:readonly {from:string;to:string;hours:number}[];dates:number;consecutiveGigs:number;restDays:number;history:readonly FatigueEvent[];maxGigBudget:number}
export function planNpcTour(i:TourInput){
 const now=Date.parse(i.now);
 if(!Number.isFinite(now)||!i.originCity||![i.dates,i.consecutiveGigs,i.restDays,i.maxGigBudget].every(Number.isSafeInteger)||i.dates<2||i.dates>30||i.consecutiveGigs<1||i.consecutiveGigs>7||i.restDays<1||i.restDays>14||i.maxGigBudget<0)throw new Error("Invalid tour settings");
 const markets=new Map(i.markets.map(m=>[m.countryCode,m]));
 const routes=new Map<string,number>();
 for(const t of i.travel){if(!t.from||!t.to||!Number.isFinite(t.hours)||t.hours<0||t.hours>48)throw new Error("Invalid travel route");const k=JSON.stringify([t.from,t.to]);if(routes.has(k))throw new Error("Duplicate route");routes.set(k,t.hours);}
 if(i.maxGigBudget<i.dates||!careerLimitsAt(i.artist,now).canTour)return null;
 const selected: Array<VenueSlot & {expectedAttendance:number;travelHours:number}>=[], history=[...i.history];
 const used=new Set<string>();
 let city=i.originCity,available=now,streak=0;
 const sorted=[...i.slots].sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt)||a.venueId.localeCompare(b.venueId));
 for(const slot of sorted){
  const start=Date.parse(slot.startsAt),end=start+2*H;
  if(!Number.isFinite(start)||start>now+90*D||used.has(slot.cityId)||!careerLimitsAt(i.artist,end).canPlan)continue;
  const market=markets.get(slot.countryCode);if(!market)continue;
  const hours=city===slot.cityId?0:routes.get(JSON.stringify([city,slot.cityId]));
  if(hours===undefined||start<available+hours*H+2*H)continue;
  if(streak>=i.consecutiveGigs&&start<available+i.restDays*D+hours*H+2*H)continue;
  if(selected.length&&start<Date.parse(selected[selected.length-1].startsAt)+D)continue;
  const gig=selectNpcGig(market,i.fame,[slot],i.now);if(!gig)continue;
  const fraction=Math.min(1,Math.max(0,(start-i.artist.careerStartedAt)/(i.artist.maxCareerDays*D)));
  const readiness=npcFatigue({asOf:new Date(start-hours*H).toISOString(),careerFraction:fraction,events:history});
  if(readiness.fatigue+hours*.012*(1+.75*fraction)>.55)continue;
  if(streak>=i.consecutiveGigs)streak=0;
  selected.push({...gig,travelHours:hours});used.add(slot.cityId);
  history.push({id:JSON.stringify([slot.venueId,slot.startsAt]),endsAt:new Date(end).toISOString(),durationMinutes:120,travelHours:hours});
  city=slot.cityId;available=end;streak++;
  if(selected.length===i.dates)return {dates:selected,startsAt:selected[0].startsAt,endsAt:new Date(end).toISOString(),countries:[...new Set(selected.map(s=>s.countryCode))]};
 }
 return null;
}
