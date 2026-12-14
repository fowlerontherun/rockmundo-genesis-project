import { useId } from "react";
import { getGuineaPigCoatPreview } from "./guineaPigCoatPreviews";

/** Original vector breed studies. The coat styles are representative examples,
 * not an individual pet's inherited phenotype. No remote image dependencies. */
const ART = {
  "guinea-pig:american": {coat:"#b57b47",face:"#a46135",light:"#fbebd8",dark:"#71482f",ear:"#b9877e",outline:"M19 94 Q17 66 46 56 Q72 47 99 60 Q121 57 135 77 Q147 94 132 111 Q103 123 55 119 Q25 116 19 94Z",style:"smooth"},
  "guinea-pig:abyssinian": {coat:"#c98c49",face:"#e4bd82",light:"#fff0d3",dark:"#84512f",ear:"#c59487",outline:"M18 96 L13 83 25 79 17 66 34 66 33 49 49 56 59 42 70 53 86 44 99 60 111 51 116 65 132 64 128 78 144 88 136 101 140 112 117 116 102 124 87 119 62 125 42 118 25 118Z",style:"rosettes"},
  "guinea-pig:peruvian": {coat:"#b98859",face:"#a26b41",light:"#f5d9ab",dark:"#795133",ear:"#b98b80",outline:"M14 115 Q14 66 39 51 Q66 36 95 54 Q130 46 144 82 L153 121 133 117 121 127 107 121 90 128 75 120 58 126 43 120 25 126Z",style:"long-fringe"},
  "guinea-pig:teddy": {coat:"#88776b",face:"#a18d7b",light:"#eadccb",dark:"#57483f",ear:"#b28c87",outline:"M20 99 Q11 88 21 81 Q14 68 29 64 Q27 51 42 54 Q48 42 60 50 Q71 42 82 51 Q98 45 109 58 Q122 52 130 66 Q143 66 140 82 Q153 94 139 103 Q140 117 120 117 Q110 128 95 120 Q81 129 69 121 Q47 129 36 119 Q20 118 20 99Z",style:"plush"},
  "guinea-pig:silkie": {coat:"#b48a66",face:"#c79765",light:"#fff2d8",dark:"#79563e",ear:"#c08c80",outline:"M9 117 Q18 86 37 63 Q60 37 91 52 Q124 50 140 77 Q151 98 144 113 Q127 122 98 121 L72 125 52 120 29 125 16 122Z",style:"swept-long"},
} as const;

export function hasGuineaPigPortrait(breedId:string):boolean {
  return Object.prototype.hasOwnProperty.call(ART,breedId);
}

export function GuineaPigPortrait({breedId,name,className="",previewCoat}:{breedId:string;name:string;className?:string;previewCoat?:string}){
  const clipId=useId();
  if(!hasGuineaPigPortrait(breedId)) return null;
  const base=ART[breedId as keyof typeof ART];
  const preview=getGuineaPigCoatPreview(previewCoat);
  const a=preview?{...base,...preview}:base;
  return <svg viewBox="0 0 160 144" role="img" aria-label={name+(preview?" — "+preview.label+" coat preview":" illustrative breed portrait")} className={"aspect-square w-full rounded-md bg-muted/30 "+className}>
    <rect width="160" height="144" rx="12" fill="#e5e7d9"/>
    <ellipse cx="79" cy="126" rx="64" ry="7" fill="#b3b9a2" opacity=".6"/>
    <path d={a.outline} fill={a.coat} stroke={a.dark} strokeWidth="2" strokeLinejoin="round"/>
    {preview?.patch&&<><defs><clipPath id={clipId}><path d={a.outline}/></clipPath></defs><g clipPath={"url(#"+clipId+")"} fill={a.light}><path d="M45 45 Q76 44 79 65 Q60 85 80 104 L67 131 L42 128 Q61 100 42 79Z"/><ellipse cx="119" cy="104" rx="18" ry="24"/></g></>}
    <ellipse cx="56" cy="117" rx="13" ry="6" fill={a.light} stroke={a.dark} strokeWidth="1"/>
    <ellipse cx="117" cy="118" rx="12" ry="6" fill={a.light} stroke={a.dark} strokeWidth="1"/>
    {a.style==="smooth"&&!preview&&<path d="M31 70 Q49 53 65 56 Q54 85 70 119 L38 115 Q18 103 22 84Z" fill={a.light}/>}
    {a.style==="rosettes"&&<g stroke={a.dark} strokeWidth="2" fill="none" strokeLinecap="round">
      <path d="M29 82 Q43 60 59 78 Q69 92 52 96 Q37 99 41 85 Q45 77 52 84"/>
      <path d="M61 56 Q84 51 87 69 Q86 83 73 78 Q64 73 71 65"/>
      <path d="M28 104 L40 101 M56 109 L60 96 M72 92 L79 82 M94 57 L96 67"/>
    </g>}
    {a.style==="plush"&&<g fill="none" stroke={a.light} strokeWidth="2" opacity=".65" strokeLinecap="round">
      {[0,1,2,3,4].map(i=><path key={i} d={`M${29+i*10} ${72+(i%2)*8} q5 -6 10 0 m-10 14 q5 -6 10 0 m-10 14 q5 -6 10 0`}/>)}
    </g>}
    {a.style==="long-fringe"&&<g fill="none" stroke={a.light} strokeWidth="4" strokeLinecap="round">
      <path d="M43 57 Q23 89 25 119 M58 50 Q42 85 43 121 M76 53 Q55 94 62 122 M89 56 Q78 92 83 121"/>
    </g>}
    {a.style==="swept-long"&&<g fill="none" stroke={a.light} strokeWidth="4" strokeLinecap="round">
      <path d="M90 61 Q62 61 20 117 M86 73 Q59 80 36 119 M86 87 Q68 99 56 120 M92 97 Q83 108 76 119"/>
    </g>}
    <path d="M92 73 Q84 58 91 53 Q104 53 109 65 L111 77Z" fill={a.ear} stroke={a.dark} strokeWidth="2"/>
    <path d="M124 71 Q124 53 135 57 Q144 65 137 79Z" fill={a.ear} stroke={a.dark} strokeWidth="2"/>
    <path d="M83 85 Q83 65 109 65 Q134 65 142 86 Q150 104 134 114 Q113 124 93 112 Q80 103 83 85Z" fill={a.face} stroke={a.dark} strokeWidth="2"/>
    <path d="M91 97 Q109 88 124 94 Q144 93 140 106 Q131 117 112 116 Q93 114 91 97Z" fill={a.light}/>
    {a.style==="long-fringe"&&<path d="M84 75 Q90 52 114 55 Q129 61 131 77 Q118 66 113 89 Q105 74 96 88 Q99 76 84 75Z" fill={a.coat} stroke={a.dark} strokeWidth="1.5"/>}
    <ellipse cx="102" cy="85" rx="4.8" ry="5.5" fill="#28252a"/>
    <circle cx="100.5" cy="83.5" r="1.5" fill="#fff"/>
    <ellipse cx="130" cy="85" rx="4.8" ry="5.5" fill="#28252a"/>
    <circle cx="128.5" cy="83.5" r="1.5" fill="#fff"/>
    <path d="M111 98 Q116 94 121 98 Q120 103 116 104 Q112 103 111 98Z" fill="#a87075"/>
    <path d="M116 104 V107 M116 107 Q111 111 108 107 M116 107 Q121 111 124 107" fill="none" stroke="#70544b" strokeWidth="1.4" strokeLinecap="round"/>
    <g stroke={a.dark} strokeWidth="1" opacity=".6" strokeLinecap="round"><path d="M105 100 L92 97 M105 104 L91 106 M127 100 L140 97 M127 104 L141 106"/></g>
  </svg>;
}
