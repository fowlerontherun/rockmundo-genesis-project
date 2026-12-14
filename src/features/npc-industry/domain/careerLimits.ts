const day=86400000;
export interface CareerLimits {
 careerStartedAt:number; maxCareerDays:number; maxSkill:number; currentSkill:number;
 tourFrequencyDays:number; lastTourAt:number|null; retiredAt:number|null;
}
export function careerLimitsAt(a:CareerLimits,now:number,outstandingCommitments=0){
 if(![now,a.careerStartedAt].every(Number.isFinite)||![a.maxCareerDays,a.maxSkill,a.tourFrequencyDays].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isSafeInteger(a.currentSkill)||a.currentSkill<0||a.currentSkill>a.maxSkill||a.maxSkill>100||!Number.isSafeInteger(outstandingCommitments)||outstandingCommitments<0||[a.lastTourAt,a.retiredAt].some(n=>n!==null&&!Number.isFinite(n)))throw new Error("Invalid career limits");
 const ageDays=Math.max(0,(now-a.careerStartedAt)/day);
 const fraction=ageDays/a.maxCareerDays;
 const tourMultiplier=fraction>=.9?4:fraction>=.75?3:fraction>=.5?2:1;
 const tourIntervalDays=a.tourFrequencyDays*tourMultiplier;
 const retirementDue=fraction>=1;
 const canPlan=a.retiredAt===null&&!retirementDue&&now>=a.careerStartedAt;
 return {ageDays,tourIntervalDays,retirementDue,canPlan,canTour:canPlan&&(a.lastTourAt===null||now-a.lastTourAt>=tourIntervalDays*day),shouldRetire:a.retiredAt===null&&retirementDue&&outstandingCommitments===0};
}
export function cappedSkill(a:Pick<CareerLimits,"currentSkill"|"maxSkill">,gain:number){
 if(![a.currentSkill,a.maxSkill,gain].every(Number.isSafeInteger)||a.maxSkill<1||a.maxSkill>100||a.currentSkill<0||a.currentSkill>a.maxSkill||gain<0)throw new Error("Invalid skill gain");
 return Math.min(a.maxSkill,a.currentSkill+gain);
}
