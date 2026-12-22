export type SingerCue={x:number;action:string;progress:number;strength?:number;reach?:number};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>{const u=clamp(v);return u*u*(3-2*u);};

export function automaticSingalong(rhythm:number,section:string,progress:number,energy:number,genre:string|null|undefined,enabled:boolean){
  if(!enabled||![rhythm,progress,energy].every(Number.isFinite)||section!=='chorus'||/jazz|acoustic|folk|classical/i.test(genre??''))return null;
  const t=((rhythm%24)+24)%24;
  if(t<16||t>=20)return null;
  const strength=ease((energy-.6)/.25)*ease((progress-.14)/.12)*(1-ease((progress-.78)/.14));
  if(strength<.001)return null;
  return {progress:(t-16)/4,strength};
}

/** Early invitation, microphone offered outward, then singer resumes.
 * The free hand stays in front of the body; no root movement is needed. */
export function singalongPose(progress:number,strength=1){
  const p=clamp(progress),w=clamp(strength);
  const invite=ease(p/.16)*(1-ease((p-.78)/.22))*w;
  const response=ease((p-.24)/.16)*(1-ease((p-.66)/.20))*w;
  return {invite,response};
}

/** Delayed response from a near-to-far pocket. Large arenas use a broader
 * reach, while identity variation prevents every fan responding at once. */
export function audienceResponseWeight(distance:number,personality:number,progress:number,reach:number,strength=1){
  if(![distance,personality,progress,reach,strength].every(Number.isFinite)||reach<=0)return 0;
  const d=clamp(distance/reach);
  const delay=.08+d*.28+clamp(personality)*.06;
  return ease((progress-delay)/.15)*(1-ease((progress-.76)/.24))*(1-ease(d))*clamp(strength);
}
export const AUDIENCE_RESPONSE_GLSL=`
float singerResponseWeight(float distanceToSinger,float personality,float progress,float reach,float strength){
  float d=clamp(distanceToSinger/max(1.,reach),0.,1.);
  float delay=.08+d*.28+clamp(personality,0.,1.)*.06;
  return smoothstep(0.,.15,progress-delay)*(1.-smoothstep(.76,1.,progress))*(1.-smoothstep(0.,1.,d))*clamp(strength,0.,1.);
}
`;
