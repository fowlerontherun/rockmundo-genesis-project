import { PET_BREEDS } from "./catalog";
import { GuineaPigPortrait,hasGuineaPigPortrait } from "./GuineaPigPortrait";
import { RabbitPortrait,hasRabbitPortrait } from "./RabbitPortrait";
import { CatPortrait,hasCatPortrait } from "./CatPortrait";
import { DogPortrait,hasDogPortrait } from "./DogPortrait";

/** Original, editable vector artwork for the first four catalogue entries.
 * Illustrative breed portraits, not a claim about an individual animal's coat.
 * No remote assets, paid generation, or random appearance on each render.
 */
const HAMSTER_ART = {
  "hamster:syrian": {coat:"#c58944",light:"#f7e1b5",dark:"#925b31",ear:"#d7a787",body:"M35 106 Q21 88 32 65 Q42 42 79 43 Q116 43 128 66 Q141 88 124 107 Q110 121 79 121 Q49 121 35 106Z",earX:48,earY:39,earR:16,headX:80,headY:74,headRX:42,headRY:37,mark:"M43 77 Q52 94 80 100 Q108 94 117 77 L113 101 Q80 119 47 101Z",eyeX:18},
  "hamster:roborovski": {coat:"#d9b482",light:"#fff1d6",dark:"#ab8658",ear:"#e7bea0",body:"M41 108 Q31 94 40 77 Q51 58 80 59 Q109 59 120 77 Q129 94 119 108 Q104 120 80 120 Q56 120 41 108Z",earX:54,earY:48,earR:13,headX:80,headY:78,headRX:36,headRY:31,mark:"M46 80 Q59 89 80 93 Q101 89 114 80 Q109 105 80 110 Q51 105 46 80Z",eyeX:16},
  "hamster:winter-white": {coat:"#d4dbe0",light:"#f9faf7",dark:"#788695",ear:"#c3aeb0",body:"M35 105 Q23 90 36 71 Q49 51 80 51 Q111 51 124 71 Q137 90 125 105 Q109 122 80 122 Q51 122 35 105Z",earX:51,earY:45,earR:12,headX:80,headY:77,headRX:39,headRY:34,mark:"M43 80 Q80 100 117 80 Q111 105 80 111 Q49 105 43 80Z",eyeX:17},
  "hamster:chinese": {coat:"#9e8c79",light:"#e9dfcc",dark:"#5d5047",ear:"#d5acaa",body:"M29 109 Q15 89 38 76 Q58 63 80 64 Q109 64 131 83 Q142 94 127 108 Q108 119 80 119 Q47 119 29 109Z",earX:57,earY:45,earR:14,headX:80,headY:77,headRX:31,headRY:35,mark:"M51 83 Q62 91 80 95 Q98 91 109 83 Q101 105 80 111 Q59 105 51 83Z",eyeX:14},
} as const;

export function hasPetBreedPortrait(breedId:string):boolean {
  return Object.prototype.hasOwnProperty.call(HAMSTER_ART,breedId)||hasGuineaPigPortrait(breedId)||hasRabbitPortrait(breedId)||hasCatPortrait(breedId)||hasDogPortrait(breedId);
}

export function PetBreedPortrait({breedId,className=""}:{breedId:string;className?:string}){
  const breed=PET_BREEDS.find(b=>b.id===breedId);
  const name=breed?.name??"Unknown breed";
  if(!hasPetBreedPortrait(breedId)) return <div className={"flex aspect-square items-center justify-center rounded-md border border-dashed bg-muted/30 p-2 text-center text-xs text-muted-foreground "+className} aria-label={name+" portrait unavailable"}>Portrait pending</div>;
  if(hasGuineaPigPortrait(breedId)) return <GuineaPigPortrait breedId={breedId} name={name} className={className}/>;
  if(hasRabbitPortrait(breedId)) return <RabbitPortrait breedId={breedId} name={name} className={className}/>;
  if(hasCatPortrait(breedId)) return <CatPortrait breedId={breedId} name={name} className={className}/>;
  if(hasDogPortrait(breedId)) return <DogPortrait breedId={breedId} name={name} className={className}/>;
  const a=HAMSTER_ART[breedId as keyof typeof HAMSTER_ART];
  return <svg viewBox="0 0 160 144" role="img" aria-label={name+" illustrative breed portrait"} className={"aspect-square w-full rounded-md bg-muted/30 "+className}>
    <rect width="160" height="144" rx="12" fill="#e6e5db"/>
    <ellipse cx="80" cy="123" rx="55" ry="8" fill="#c1b9a7" opacity=".6"/>
    {breedId==="hamster:chinese"&&<path d="M126 102 Q145 106 148 113 Q151 120 140 119" fill="none" stroke={a.dark} strokeWidth="4" strokeLinecap="round"/>}
    <path d={a.body} fill={a.coat} stroke={a.dark} strokeWidth="2"/>
    <ellipse cx="56" cy="115" rx="13" ry="6" fill={a.light}/>
    <ellipse cx="104" cy="115" rx="13" ry="6" fill={a.light}/>
    {[a.earX,160-a.earX].map((x,i)=><g key={i}><circle cx={x} cy={a.earY} r={a.earR} fill={a.coat} stroke={a.dark} strokeWidth="2"/><circle cx={x} cy={a.earY+1} r={a.earR-5} fill={a.ear}/></g>)}
    <ellipse cx={a.headX} cy={a.headY} rx={a.headRX} ry={a.headRY} fill={a.coat} stroke={a.dark} strokeWidth="2"/>
    {breedId==="hamster:winter-white"&&<path d="M80 45 Q75 59 80 66 Q85 59 80 45" fill={a.dark}/>}
    {breedId==="hamster:roborovski"&&<g fill={a.light}><ellipse cx="64" cy="65" rx="9" ry="4" transform="rotate(-12 64 65)"/><ellipse cx="96" cy="65" rx="9" ry="4" transform="rotate(12 96 65)"/></g>}
    <path d={a.mark} fill={a.light}/>
    {[80-a.eyeX,80+a.eyeX].map(x=><g key={x}><ellipse cx={x} cy="76" rx="5" ry="6" fill="#29252a"/><circle cx={x-1.5} cy="74" r="1.5" fill="#fff"/></g>)}
    <ellipse cx="80" cy="91" rx="5" ry="3.5" fill="#a46d70"/>
    <path d="M80 94 L80 97 M80 97 Q76 101 72 97 M80 97 Q84 101 88 97" stroke="#70544b" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <g stroke={a.dark} strokeWidth="1" opacity=".7" strokeLinecap="round">
      <path d="M65 93 L49 88 M65 97 L48 98 M95 93 L111 88 M95 97 L112 98"/>
    </g>
  </svg>;
}
