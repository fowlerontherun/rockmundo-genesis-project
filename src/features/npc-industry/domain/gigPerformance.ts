export interface PerformanceInput {
 planId:string; capacity:number; ticketsSold:number; skill:number; maxSkill:number;
 careerDays:number; venueQuality:number; fatigue:number;
}
export function simulateNpcGig(i:PerformanceInput){
 if(!i.planId||![i.capacity,i.ticketsSold,i.skill,i.maxSkill,i.careerDays].every(Number.isSafeInteger)||i.capacity<1||i.ticketsSold<0||i.ticketsSold>i.capacity||i.maxSkill<1||i.maxSkill>100||i.skill<0||i.skill>i.maxSkill||i.careerDays<0||![i.venueQuality,i.fatigue].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw new Error("Invalid performance input");
 let hash=2166136261;
 for(const c of i.planId)hash=Math.imul(hash^c.charCodeAt(0),16777619);
 const variation=(hash>>>0)/4294967295;
 const experience=Math.min(1,i.careerDays/3650);
 const quality=Math.round(Math.max(0,Math.min(100,0.72*i.skill+12*experience+10*i.venueQuality+6+(variation-.5)*12-20*i.fatigue)));
 const attendance=Math.min(i.ticketsSold,Math.floor(i.ticketsSold*(.88+.12*variation)));
 const occupancy=attendance/i.capacity;
 const engagement=attendance===0?0:Math.round(Math.min(100,quality*.8+occupancy*20));
 const fanGain=Math.min(attendance,Math.floor(attendance*Math.max(0,(engagement-40)/60)*.05));
 const fameGain=attendance===0?0:Math.min(20,Math.floor(fanGain/10));
 return {quality,attendance,engagement,fanGain,fameGain,skillGain:Math.min(i.maxSkill-i.skill,attendance>0?1:0)};
}
