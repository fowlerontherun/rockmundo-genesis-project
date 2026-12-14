import { getRabbitCoatPreview } from "./rabbitCoatPreviews";

/** Original representative rabbit breed artwork, not individual phenotypes.
 * Ear proportions, posture and markings vary by breed; all artwork is local.
 */
const ART = {
  "rabbit:mini-rex": {coat:"#b98a66",light:"#e8c4a2",dark:"#79563f",ear:"#ce9d94",body:"M27 101 Q20 78 39 64 Q59 51 84 64 Q112 64 130 90 Q142 111 119 119 Q86 127 48 120 Q27 116 27 101Z",earL:"M87 58 Q68 34 76 17 Q86 7 94 27 L102 61Z",earR:"M105 58 Q105 27 116 15 Q131 12 128 30 L119 63Z",head:[108,78,29,29],pattern:"velvet"},
  "rabbit:rex": {coat:"#9299a3",light:"#c7cdd0",dark:"#5c6675",ear:"#b0a1aa",body:"M21 103 Q13 74 39 58 Q66 44 96 63 Q124 66 137 95 Q146 116 119 122 L54 122 Q24 121 21 103Z",earL:"M86 59 Q68 29 76 12 Q87 1 97 24 L102 59Z",earR:"M105 57 Q109 24 124 10 Q137 8 132 32 L119 63Z",head:[109,77,30,30],pattern:"velvet"},
  "rabbit:dutch": {coat:"#383b42",light:"#fff3e5",dark:"#28282f",ear:"#b08b8f",body:"M25 103 Q16 75 42 60 Q66 48 91 66 Q120 67 133 90 Q144 110 121 121 Q82 129 47 119 Q25 118 25 103Z",earL:"M86 58 Q75 32 78 16 Q88 5 97 25 L101 60Z",earR:"M105 59 Q111 27 122 16 Q135 13 130 35 L119 62Z",head:[108,78,29,28],pattern:"dutch"},
  "rabbit:english-spot": {coat:"#faf1e5",light:"#fff9ed",dark:"#635753",ear:"#c99b96",body:"M16 105 Q13 77 34 59 Q57 41 84 58 Q111 67 132 87 Q147 107 126 119 Q105 126 79 120 Q52 125 28 119 Q16 116 16 105Z",earL:"M88 58 Q69 28 76 10 Q88 1 98 25 L103 61Z",earR:"M107 59 Q111 21 126 7 Q141 5 134 32 L120 64Z",head:[110,77,27,27],pattern:"spots"},
  "rabbit:havana": {coat:"#815039",light:"#ab7555",dark:"#513328",ear:"#af8079",body:"M26 103 Q20 77 40 62 Q63 51 88 64 Q117 64 134 93 Q142 116 115 122 Q81 127 49 120 Q28 120 26 103Z",earL:"M89 59 Q75 35 80 20 Q92 9 98 28 L104 61Z",earR:"M106 60 Q111 29 121 18 Q133 16 128 37 L119 65Z",head:[108,80,28,28],pattern:"solid"},
  "rabbit:flemish-giant": {coat:"#a3957d",light:"#ddd0b6",dark:"#726650",ear:"#c29b8f",body:"M12 100 Q5 69 34 49 Q62 31 95 52 Q126 57 140 86 Q156 112 130 122 Q89 132 40 123 Q15 121 12 100Z",earL:"M84 57 Q64 23 72 7 Q84 -3 96 19 L103 59Z",earR:"M106 58 Q110 19 125 4 Q140 -1 136 30 L122 62Z",head:[109,73,34,34],pattern:"agouti"},
  "rabbit:mixed": {coat:"#c4a080",light:"#fff0dc",dark:"#82644f",ear:"#c79289",body:"M23 103 Q14 80 36 65 Q58 49 83 64 Q109 60 132 89 Q144 109 124 120 Q89 128 51 122 Q27 119 23 103Z",earL:"M86 58 Q65 38 70 21 Q81 10 95 32 L102 61Z",earR:"M105 59 Q108 32 120 19 Q134 19 130 39 L119 64Z",head:[107,78,30,30],pattern:"patches"},
} as const;

export function hasRabbitPortrait(breedId:string):boolean {
  return Object.prototype.hasOwnProperty.call(ART,breedId);
}

export function RabbitPortrait({breedId,name,className="",previewCoat}:{breedId:string;name:string;className?:string;previewCoat?:string}){
  if(!hasRabbitPortrait(breedId)) return null;
  const base=ART[breedId as keyof typeof ART];
  const preview=getRabbitCoatPreview(previewCoat);
  const a=preview?{...base,coat:base.pattern==="spots"?base.coat:preview.coat,light:base.pattern==="spots"||base.pattern==="dutch"||base.pattern==="patches"?base.light:preview.light,dark:preview.dark}:base;
  const spotColour=preview?.mark??"#62534e";
  const earColour=base.pattern==="spots"&&preview?preview.mark:a.coat;
  const [x,y,rx,ry]=a.head;
  const outline={stroke:a.dark,strokeWidth:2,strokeLinejoin:"round" as const};
  return <svg viewBox="0 0 160 144" role="img" aria-label={name+(preview?" — "+preview.label+" coat preview":" illustrative breed portrait")} className={"aspect-square w-full rounded-md bg-muted/30 "+className}>
    <rect width="160" height="144" rx="12" fill="#e2eadc"/>
    <ellipse cx="80" cy="126" rx="66" ry="8" fill="#b0bea5" opacity=".6"/>
    <circle cx="24" cy="91" r="15" fill={a.light} {...outline}/>
    <path d={a.body} fill={a.coat} {...outline}/>
    {a.pattern==="dutch"&&<path d="M49 58 Q66 51 83 64 L97 76 Q80 93 83 122 Q64 126 48 119 Q56 85 49 58Z" fill={a.light}/>}
    {a.pattern==="spots"&&<g fill={spotColour}><path d="M27 66 Q55 43 85 60 L99 68 L94 73 Q58 54 29 74Z"/><ellipse cx="37" cy="86" rx="9" ry="6" transform="rotate(-20 37 86)"/><ellipse cx="53" cy="100" rx="7" ry="5"/><circle cx="70" cy="85" r="4"/><circle cx="33" cy="106" r="4"/></g>}
    {a.pattern==="patches"&&<path d="M22 92 Q37 69 54 74 Q71 85 59 119 L43 120 Q22 118 22 92Z" fill={a.light}/>}
    {(a.pattern==="agouti"||a.pattern==="velvet")&&<g fill="none" stroke={a.light} opacity=".55" strokeWidth="1.7" strokeLinecap="round"><path d="M35 78 Q54 61 73 68 M29 92 Q51 78 70 83 M38 105 Q59 94 77 101"/>{a.pattern==="agouti"&&<path d="M44 56 L48 62 M58 50 L63 57 M72 50 L77 58 M87 57 L92 65 M44 90 L49 95"/>}</g>}
    <ellipse cx="53" cy="114" rx="24" ry="12" fill={a.coat} {...outline}/>
    <ellipse cx="120" cy="119" rx="15" ry="6" fill={a.light} {...outline}/>
    <path d={a.earL} fill={earColour} {...outline}/>
    <path d={a.earR} fill={earColour} {...outline}/>
    <path d="M87 48 Q80 29 85 23 Q90 21 96 49Z M112 48 Q116 29 122 23 Q126 21 122 39 L117 50Z" fill={a.ear}/>
    <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={a.coat} {...outline}/>
    {a.pattern==="dutch"&&<path d="M108 51 Q115 63 116 77 L129 96 Q115 108 98 102 L103 84Z" fill={a.light}/>}
    {a.pattern==="spots"&&<g fill={spotColour}><ellipse cx="94" cy="75" rx="8" ry="9"/><ellipse cx="125" cy="75" rx="8" ry="9"/><path d="M108 89 Q102 83 99 88 Q98 95 108 96 Q119 96 120 89 Q116 84 108 89Z"/></g>}
    {a.pattern==="patches"&&<path d="M81 73 Q90 54 104 58 L110 77 Q100 89 85 89Z" fill={a.dark}/>}
    <ellipse cx={x-13} cy={y-4} rx="4.8" ry="6" fill="#27252a"/>
    <ellipse cx={x+14} cy={y-4} rx="4.8" ry="6" fill="#27252a"/>
    <circle cx={x-14.4} cy={y-6} r="1.5" fill="#fff"/>
    <circle cx={x+12.6} cy={y-6} r="1.5" fill="#fff"/>
    <ellipse cx={x-7} cy={y+13} rx="9" ry="7" fill={a.light}/>
    <ellipse cx={x+8} cy={y+13} rx="9" ry="7" fill={a.light}/>
    <path d={`M${x-5} ${y+7} Q${x} ${y+4} ${x+5} ${y+7} L${x} ${y+12}Z`} fill="#a77379"/>
    <path d={`M${x} ${y+12} v4 q-4 4 -8 0 M${x} ${y+16} q4 4 8 0`} fill="none" stroke={a.dark} strokeWidth="1.4" strokeLinecap="round"/>
    <g stroke={a.dark} opacity=".6" strokeWidth="1" strokeLinecap="round"><path d={`M${x-15} ${y+10} l-14 -4 m14 8 l-15 2 M${x+15} ${y+10} l14 -4 m-14 8 l15 2`}/></g>
  </svg>;
}
