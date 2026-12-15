import { getDogCoatPreview } from "./dogCoatPreviews";

/** Original, local, representative breed illustrations; not individual genetic traits. */
type Ear="drop"|"long-drop"|"prick"|"fold"|"butterfly"|"round";
type Fur="smooth"|"feathered"|"ruff"|"curly";
type Pattern="solid"|"blaze"|"tricolour"|"saddle"|"spots"|"patch";
type DogArt={coat:string;light:string;dark:string;ear:Ear;fur:Fur;pattern:Pattern;head:[number,number];muzzle:[number,number];body:string;earColour?:string};
const ART:Record<string,DogArt>={
  "dog:labrador":{coat:"#d0a45f",light:"#ebcf99",dark:"#89683f",ear:"drop",fur:"smooth",pattern:"solid",head:[37,33],muzzle:[24,19],body:"M31 119 Q26 94 53 88 L107 88 Q134 94 129 119 Q80 135 31 119Z"},
  "dog:golden-retriever":{coat:"#c79850",light:"#f5d89f",dark:"#956e3c",ear:"long-drop",fur:"feathered",pattern:"solid",head:[36,33],muzzle:[22,18],body:"M27 120 L23 109 35 102 29 94 54 86 L106 86 131 94 125 102 137 109 133 120 Q80 139 27 120Z"},
  "dog:border-collie":{coat:"#363b43",light:"#faf2e6",dark:"#262a30",ear:"fold",fur:"ruff",pattern:"blaze",head:[31,34],muzzle:[20,18],body:"M30 120 L25 108 38 100 33 90 57 86 L103 86 127 90 122 100 135 108 130 120 Q80 137 30 120Z"},
  "dog:beagle":{coat:"#ba8148",light:"#fff0dd",dark:"#57443a",ear:"long-drop",fur:"smooth",pattern:"tricolour",head:[33,31],muzzle:[21,17],body:"M37 121 Q29 98 55 89 L105 89 Q131 98 123 121 Q80 134 37 121Z",earColour:"#a56b3d"},
  "dog:poodle":{coat:"#d8c2a9",light:"#f8e7d2",dark:"#987d69",ear:"long-drop",fur:"curly",pattern:"solid",head:[28,33],muzzle:[17,21],body:"M35 118 Q27 109 37 101 Q30 90 49 87 Q55 76 70 83 L90 83 Q105 76 111 87 Q130 90 123 101 Q133 109 125 118 Q80 137 35 118Z"},
  "dog:greyhound":{coat:"#a3a6ad",light:"#e2dfd9",dark:"#6a6c75",ear:"fold",fur:"smooth",pattern:"blaze",head:[25,34],muzzle:[15,24],body:"M43 121 Q35 96 62 82 L98 82 Q125 96 117 121 Q80 132 43 121Z"},
  "dog:whippet":{coat:"#bfa78b",light:"#fff1dc",dark:"#8a735e",ear:"fold",fur:"smooth",pattern:"patch",head:[24,31],muzzle:[14,22],body:"M47 121 Q39 100 63 88 L97 88 Q121 100 113 121 Q80 131 47 121Z"},
  "dog:cocker-spaniel":{coat:"#ae7043",light:"#e4b783",dark:"#784a34",ear:"long-drop",fur:"feathered",pattern:"solid",head:[32,30],muzzle:[21,16],body:"M32 119 L27 110 38 102 33 94 57 89 L103 89 127 94 122 102 133 110 128 119 Q80 137 32 119Z"},
  "dog:springer-spaniel":{coat:"#87543f",light:"#fff3e1",dark:"#57392f",ear:"long-drop",fur:"feathered",pattern:"patch",head:[32,32],muzzle:[20,18],body:"M29 120 L24 110 36 103 31 94 55 87 L105 87 129 94 124 103 136 110 131 120 Q80 138 29 120Z"},
  "dog:jack-russell":{coat:"#f1e6d5",light:"#fff8eb",dark:"#a77347",ear:"fold",fur:"smooth",pattern:"patch",head:[28,29],muzzle:[18,17],body:"M40 120 Q33 99 59 91 L101 91 Q127 99 120 120 Q80 133 40 120Z",earColour:"#b88454"},
  "dog:german-shepherd":{coat:"#b9854c",light:"#e1be84",dark:"#383337",ear:"prick",fur:"ruff",pattern:"saddle",head:[33,34],muzzle:[19,22],body:"M25 120 L20 108 34 99 28 89 54 84 L106 84 132 89 126 99 140 108 135 120 Q80 140 25 120Z"},
  "dog:great-dane":{coat:"#ad9072",light:"#d4bfa4",dark:"#62534b",ear:"drop",fur:"smooth",pattern:"saddle",head:[34,36],muzzle:[24,23],body:"M24 121 Q16 94 50 84 L110 84 Q144 94 136 121 Q80 139 24 121Z"},
  "dog:bernese":{coat:"#303238",light:"#fff0df",dark:"#23262b",ear:"drop",fur:"ruff",pattern:"tricolour",head:[38,34],muzzle:[25,19],body:"M20 122 L15 109 30 101 24 90 51 84 L109 84 136 90 130 101 145 109 140 122 Q80 142 20 122Z"},
  "dog:chihuahua":{coat:"#b98b61",light:"#ead1ab",dark:"#805b44",ear:"butterfly",fur:"smooth",pattern:"solid",head:[29,26],muzzle:[15,13],body:"M47 120 Q40 102 63 94 L97 94 Q120 102 113 120 Q80 131 47 120Z"},
  "dog:shetland-sheepdog":{coat:"#c38e58",light:"#f8ead7",dark:"#805a42",ear:"fold",fur:"ruff",pattern:"blaze",head:[27,32],muzzle:[16,19],body:"M25 119 L20 107 35 99 27 89 55 86 L105 86 133 89 125 99 140 107 135 119 Q80 140 25 119Z"},
  "dog:bichon":{coat:"#f3eee4",light:"#fffdf6",dark:"#b8afa5",ear:"round",fur:"curly",pattern:"solid",head:[33,29],muzzle:[18,15],body:"M32 120 Q23 110 34 101 Q27 90 47 89 Q54 78 68 85 L92 85 Q106 78 113 89 Q133 90 126 101 Q137 110 128 120 Q80 139 32 120Z"},
  "dog:papillon":{coat:"#f6e9d6",light:"#fff8eb",dark:"#916344",ear:"butterfly",fur:"feathered",pattern:"patch",head:[26,27],muzzle:[15,14],body:"M40 120 L33 111 43 102 39 94 59 91 L101 91 121 94 117 102 127 111 120 120 Q80 134 40 120Z",earColour:"#ad784c"},
  "dog:dalmatian":{coat:"#f9f3e7",light:"#fffaf1",dark:"#3b3a3f",ear:"drop",fur:"smooth",pattern:"spots",head:[30,34],muzzle:[19,20],body:"M32 121 Q23 97 55 86 L105 86 Q137 97 128 121 Q80 136 32 121Z"},
  "dog:samoyed":{coat:"#f3eee6",light:"#fffdf6",dark:"#b7b3ae",ear:"prick",fur:"ruff",pattern:"solid",head:[34,32],muzzle:[21,16],body:"M24 121 L18 108 32 100 25 89 54 84 L106 84 135 89 128 100 142 108 136 121 Q80 141 24 121Z"},
  "dog:mixed":{coat:"#a98263",light:"#e9d5bb",dark:"#685044",ear:"fold",fur:"smooth",pattern:"patch",head:[31,30],muzzle:[19,17],body:"M35 120 Q28 97 57 90 L103 90 Q132 97 125 120 Q80 134 35 120Z"},
};
const EARS:Record<Ear,string>={
  drop:"M48 41 Q23 34 23 64 Q20 91 38 93 Q47 84 48 64Z",
  "long-drop":"M48 40 Q19 31 17 65 Q10 102 26 113 Q39 117 45 95 L53 60Z",
  prick:"M48 46 L31 12 Q27 5 37 9 L66 37Z",
  fold:"M49 43 Q24 19 26 40 L33 66 Q43 63 53 55Z",
  butterfly:"M50 44 Q35 12 17 13 Q6 20 18 44 L28 69 Q42 69 53 55Z",
  round:"M49 44 Q24 32 20 55 Q15 80 35 89 Q51 83 50 63Z",
};
export function hasDogPortrait(breedId:string):boolean{return Object.prototype.hasOwnProperty.call(ART,breedId);}
export function DogPortrait({breedId,name,className="",previewCoat,coatBreedId}:{coatBreedId?:string;breedId:string;name:string;className?:string;previewCoat?:string}){
  if(!hasDogPortrait(breedId))return null;
  const shape=ART[breedId];
  const colour=coatBreedId && hasDogPortrait(coatBreedId) ? ART[coatBreedId] : undefined;
  const coatSource=colour ? coatBreedId : breedId;
  const base=colour ? {...shape,coat:colour.coat,light:colour.light,dark:colour.dark,
    pattern:colour.pattern,earColour:colour.earColour} : shape;
  const preview=getDogCoatPreview(breedId,previewCoat);
  const a=preview?{...base,...preview,earColour:preview.earColour}:base;
  const [rx,ry]=a.head,[mx,my]=a.muzzle;
  const tan=preview?.tan??"#bf8149";
  const edge={stroke:a.dark,strokeWidth:1.8,strokeLinejoin:"round" as const,strokeLinecap:"round" as const};
  const darkEar=a.earColour??(a.pattern==="saddle"?a.dark:a.coat);
  return <svg viewBox="0 0 160 144" role="img" aria-label={name+(preview?" — "+preview.label+" coat preview":" illustrative breed portrait")} className={"aspect-square w-full rounded-md bg-muted/30 "+className}>
    <rect width="160" height="144" rx="12" fill="#e8e4da"/>
    <ellipse cx="80" cy="130" rx="65" ry="7" fill="#bdb7a8" opacity=".65"/>
    <path d={a.body} fill={a.coat} {...edge}/>
    {a.pattern==="tricolour"&&<path d="M40 96 Q80 85 120 96 L121 116 Q80 130 39 116Z" fill={coatSource==="dog:bernese"?(preview?.tan??"#a86d40"):a.dark}/>}
    {(a.pattern==="blaze"||a.pattern==="tricolour"||a.fur==="ruff")&&<path d="M54 91 L65 101 61 108 72 111 80 125 88 111 99 108 95 101 106 91 Q80 83 54 91Z" fill={a.light}/>}
    {a.pattern==="spots"&&<g fill={a.dark}><circle cx="43" cy="106" r="6"/><ellipse cx="108" cy="105" rx="7" ry="5"/><circle cx="70" cy="116" r="4"/></g>}
    <ellipse cx="59" cy="123" rx="15" ry="7" fill={a.light} {...edge}/><ellipse cx="101" cy="123" rx="15" ry="7" fill={a.light} {...edge}/>
    {[false,true].map(right=><g key={String(right)} transform={right?"translate(160 0) scale(-1 1)":undefined}><path d={EARS[a.ear]} fill={darkEar} {...edge}/>{(a.ear==="prick"||a.ear==="butterfly")&&<path d={a.ear==="prick"?"M47 40 L35 19 57 40Z":"M43 46 Q29 23 21 24 Q20 39 32 54Z"} fill="#d4a69e"/>}</g>)}
    <ellipse cx="80" cy="72" rx={rx} ry={ry} fill={a.coat} {...edge}/>
    {a.fur==="curly"&&<g fill={a.coat} {...edge}>{[[54,46],[66,40],[80,37],[94,40],[106,46],[48,61],[112,61]].map(([x,y])=><circle key={x+":"+y} cx={x} cy={y} r="10"/>)}</g>}
    {a.fur==="feathered"&&<g stroke={a.light} strokeWidth="2" strokeLinecap="round" fill="none"><path d="M32 63 Q26 82 30 99 M128 63 Q134 82 130 99 M46 99 L42 108 M114 99 L118 108"/></g>}
    {(a.pattern==="blaze"||a.pattern==="tricolour")&&<path d="M80 40 Q88 51 86 62 L98 83 Q93 99 80 102 Q67 99 62 83 L74 62 Q72 51 80 40Z" fill={a.light}/>}
    {a.pattern==="patch"&&<path d="M53 51 Q70 40 77 55 L75 76 Q60 85 51 72Z" fill={a.dark}/>}
    {a.pattern==="saddle"&&<path d="M80 47 Q101 50 104 71 L99 91 Q80 104 61 91 L56 71 Q59 50 80 47Z" fill={a.dark}/>}
    {a.pattern==="spots"&&<g fill={a.dark}><ellipse cx="60" cy="55" rx="6" ry="8"/><circle cx="95" cy="48" r="4"/><ellipse cx="104" cy="79" rx="6" ry="4"/><circle cx="53" cy="80" r="3"/></g>}
    {coatSource==="dog:bernese"&&<g fill={tan}><ellipse cx="61" cy="62" rx="7" ry="4"/><ellipse cx="99" cy="62" rx="7" ry="4"/></g>}
    {[63,97].map(x=><g key={x}><ellipse cx={x} cy="70" rx="5.5" ry="6.5" fill="#28252a"/><circle cx={x-1.7} cy="68" r="1.6" fill="#fff"/></g>)}
    <ellipse cx="80" cy="89" rx={mx} ry={my} fill={a.pattern==="saddle"?a.dark:a.light}/>
    <path d="M72 84 Q80 79 88 84 Q87 91 80 93 Q73 91 72 84Z" fill="#302c30"/>
    <path d="M80 93 V97 Q74 102 69 97 M80 97 Q86 102 91 97" fill="none" stroke="#504047" strokeWidth="1.6" strokeLinecap="round"/>
    <g fill={a.dark} opacity=".55"><circle cx="68" cy="90" r="1.2"/><circle cx="71" cy="94" r="1.2"/><circle cx="92" cy="90" r="1.2"/><circle cx="89" cy="94" r="1.2"/></g>
  </svg>;
}
