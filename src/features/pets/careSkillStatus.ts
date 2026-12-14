export const CARE_SKILL_SLUGS=["animal_basic_care","animal_nutrition","animal_behaviour"] as const;
export type CareSkillSlug=typeof CARE_SKILL_SLUGS[number];
export type CareSkillRow={slug:CareSkillSlug;max_level:number;status:"disabled"|"locked"|"mastered"|"learning"|"available";progress:{level:number;xp:number;required_xp:number}|null};
export type CareSkillStatus={rewards_enabled:boolean;skills:CareSkillRow[]};
export function parseCareSkillStatus(value:unknown):CareSkillStatus|undefined{
  if(!value||typeof value!=="object")return undefined;
  const {rewards_enabled,skills}=value as Record<string,unknown>;
  if(typeof rewards_enabled!=="boolean"||!Array.isArray(skills)||skills.length!==3)return undefined;
  const result:CareSkillRow[]=[];
  const int=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
  for(const row of skills){
    if(!row||typeof row!=="object")return undefined;
    const {slug,max_level,status,progress}=row as Record<string,unknown>;
    if(!CARE_SKILL_SLUGS.includes(slug as CareSkillSlug)||result.some(r=>r.slug===slug)||!int(max_level,1,20))return undefined;
    if(status!=="disabled"&&status!=="locked"&&status!=="mastered"&&status!=="learning"&&status!=="available")return undefined;
    let parsed:CareSkillRow["progress"]=null;
    if(progress!==null){
      if(!progress||typeof progress!=="object")return undefined;
      const {level,xp,required_xp}=progress as Record<string,unknown>;
      if(!int(level,0,max_level)||!int(xp,0,Number.MAX_SAFE_INTEGER)||!int(required_xp,0,Number.MAX_SAFE_INTEGER))return undefined;
      if(level===max_level?(xp!==0||required_xp!==0):required_xp<=0||xp>=required_xp)return undefined;
      parsed={level,xp,required_xp};
    }
    if(status==="learning"&&(!parsed||parsed.level<1||parsed.level>=max_level))return undefined;
    if(status==="mastered"&&(!parsed||parsed.level!==max_level))return undefined;
    if(status==="available"&&parsed&&parsed.level!==0)return undefined;
    result.push({slug:slug as CareSkillSlug,max_level,status,progress:parsed});
  }
  return {rewards_enabled,skills:CARE_SKILL_SLUGS.map(slug=>result.find(r=>r.slug===slug)!)};
}
