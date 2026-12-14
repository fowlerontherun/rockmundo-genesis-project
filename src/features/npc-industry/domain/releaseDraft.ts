export function draftRelease(input:{planKey:string;kind:"single"|"album";skill:number;maxSkill:number;existingTitles:readonly string[]}){
 if(!input.planKey.trim()||![input.skill,input.maxSkill].every(Number.isInteger)||input.skill<0||input.maxSkill>100||input.maxSkill<1||input.skill>input.maxSkill||!["single","album"].includes(input.kind))throw new Error("Invalid release input");
 const used=new Set(input.existingTitles.map(t=>t.trim().toLowerCase()));
 const hash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;};
 const first=["Quiet","Broken","Golden","Distant","Electric","Hidden","Last","Paper"];
 const second=["Signals","Skies","Promises","Roads","Hours","Echoes","Lights","Dreams"];
 const count=input.kind==="single"?1:8+hash(input.planKey)%5;
 const tracks=Array.from({length:count},(_,i)=>{
 const key=input.planKey+":track:"+i,h=hash(key),stem=first[h%8]+" "+second[(h>>>8)%8];
 let title=stem;for(let n=2;used.has(title.toLowerCase());n++)title=stem+" "+n;
 used.add(title.toLowerCase());
 return {key,title,quality:Math.max(0,Math.min(input.maxSkill,input.skill+(h%15)-7))};
 });
 return {title:input.kind==="single"?tracks[0].title:"Beyond "+second[hash(input.planKey)%8],tracks};
}
