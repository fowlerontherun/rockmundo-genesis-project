export type PetEnrichment={enabled:boolean;confidence:number;sessions:number;last_session_at:string|null;next_progress_at:string|null};
export function parsePetEnrichment(value:unknown):PetEnrichment|undefined{
  if(!value||typeof value!=="object")return undefined;
  const {enabled,confidence,sessions,last_session_at,next_progress_at}=value as Record<string,unknown>;
  const score=(n:unknown):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=100;
  const date=(n:unknown):n is string=>typeof n==="string"&&Number.isFinite(Date.parse(n));
  if(typeof enabled!=="boolean"||!score(confidence)||!score(sessions))return undefined;
  if(last_session_at!==null&&!date(last_session_at))return undefined;
  const lastSession = date(last_session_at) ? last_session_at : null;
  if(next_progress_at!==null&&!date(next_progress_at))return undefined;
  const nextProgress = date(next_progress_at) ? next_progress_at : null;
  if(sessions===0?(confidence!==0||last_session_at!==null):(confidence===0||last_session_at===null))return undefined;
  if(nextProgress!==null&&(!enabled||confidence===100||lastSession===null||Date.parse(nextProgress)-Date.parse(lastSession)!==4*3600000))return undefined;
  return {enabled,confidence,sessions,last_session_at:lastSession,next_progress_at:nextProgress};
}
