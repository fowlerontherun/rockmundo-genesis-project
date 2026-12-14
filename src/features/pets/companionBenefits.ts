export type CompanionReward={earned_at:string;happiness:number;mood:number;stress:number;fatigue?:number};
export type CompanionBenefitStatus={status:"disabled"|"cooldown"|"wellness_cap"|"within_limit";next_reward_at:string|null;last_reward:CompanionReward|null};

export function parseCompanionBenefitStatus(value:unknown):CompanionBenefitStatus|undefined{
  if(!value||typeof value!=="object")return undefined;
  const {status,next_reward_at,last_reward}=value as Record<string,unknown>;
  const date=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v));
  if(status!=="disabled"&&status!=="cooldown"&&status!=="wellness_cap"&&status!=="within_limit")return undefined;
  if(status==="cooldown"?!date(next_reward_at):next_reward_at!==null)return undefined;
  let reward:CompanionReward|null=null;
  if(last_reward!==null){
    if(!last_reward||typeof last_reward!=="object")return undefined;
    const {earned_at,happiness,mood,stress,fatigue}=last_reward as Record<string,unknown>;
    const delta=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=min&&n<=max;
    if(!date(earned_at)||!delta(happiness,0,2)||!delta(mood,0,2)||!delta(stress,-2,0)||(fatigue!==undefined&&!delta(fatigue,-2,0)))return undefined;
    reward={earned_at,happiness,mood,stress,...(typeof fatigue==="number"?{fatigue}:{})};
  }
  if(status==="cooldown"&&(!reward||Date.parse(next_reward_at as string)<=Date.parse(reward.earned_at)))return undefined;
  return {status,next_reward_at:next_reward_at as string|null,last_reward:reward};
}
