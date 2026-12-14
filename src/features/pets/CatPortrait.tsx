import { getCatCoatPreview } from "./catCoatPreviews";

/** Original representative vector cat portraits. Not individual inherited phenotypes. */
type CatPattern="tabby"|"tortoiseshell"|"points"|"solid"|"bicolour"|"ticked";
type CatArt={coat:string;light:string;dark:string;eye:string;ear:string;fur:"short"|"long"|"ruff";pattern:CatPattern;head:string;ears:string;tail:string;body:string;tufts?:boolean;mittens?:boolean};
const ART:Record<string,CatArt>={
  "cat:domestic-shorthair":{coat:"#a9967e",light:"#e6d7be",dark:"#675749",eye:"#7e9847",ear:"#c99d96",fur:"short",pattern:"tabby",head:"M44 64 Q42 41 80 39 Q118 41 116 64 Q123 88 101 101 Q80 112 59 101 Q37 88 44 64Z",ears:"M45 65 L41 25 Q42 20 48 25 L69 44 M91 44 L113 25 Q119 20 119 27 L115 65",tail:"M104 119 Q151 125 142 91 Q137 75 127 83",body:"M42 119 Q36 99 56 91 L104 91 Q124 99 118 119 Q80 135 42 119Z"},
  "cat:domestic-longhair":{coat:"#b76b41",light:"#f8e9d6",dark:"#774832",eye:"#c5aa53",ear:"#d0a093",fur:"long",pattern:"tortoiseshell",head:"M40 62 L34 70 42 77 36 85 49 89 47 98 62 100 80 110 98 100 113 98 111 89 124 85 118 77 126 70 120 62 Q115 36 80 37 Q45 36 40 62Z",ears:"M44 64 L40 23 Q42 19 49 25 L70 43 M90 43 L112 24 Q119 20 120 27 L116 64",tail:"M105 119 Q152 134 146 96 Q145 78 131 77 Q116 81 125 99",body:"M34 119 L29 109 39 103 37 93 58 88 102 88 123 93 121 103 131 109 126 120 Q80 138 34 119Z"},
  "cat:maine-coon":{coat:"#8e7965",light:"#ddd0b6",dark:"#54463c",eye:"#c6a750",ear:"#b68f86",fur:"ruff",pattern:"tabby",head:"M37 61 L32 72 43 78 35 88 52 91 49 100 67 105 80 110 93 105 111 100 108 91 125 88 117 78 128 72 123 61 Q116 37 80 36 Q44 37 37 61Z",ears:"M42 61 L33 15 L38 4 L43 14 L69 41 M91 41 L117 14 L122 4 L127 15 L118 61",tail:"M106 118 Q151 134 151 96 Q149 67 133 67 Q120 75 128 97",body:"M28 121 L22 108 34 98 30 87 57 86 103 86 130 87 126 98 138 108 132 121 Q80 140 28 121Z",tufts:true},
  "cat:siamese":{coat:"#e2cbaa",light:"#f7e8d2",dark:"#574038",eye:"#55a9d1",ear:"#a67e76",fur:"short",pattern:"points",head:"M48 56 Q53 36 80 37 Q107 36 112 56 L115 73 Q106 92 80 107 Q54 92 45 73Z",ears:"M48 64 L29 18 Q26 11 34 15 L69 41 M91 41 L126 15 Q134 11 131 18 L112 64",tail:"M101 122 Q145 131 139 103 Q137 94 130 88",body:"M52 121 Q49 99 64 88 L96 88 Q111 99 108 121 Q80 132 52 121Z"},
  "cat:british-shorthair":{coat:"#8a99ad",light:"#b4c0cc",dark:"#5b697d",eye:"#d3a14c",ear:"#b398a3",fur:"short",pattern:"solid",head:"M35 65 Q34 38 80 35 Q126 38 125 65 Q130 96 104 107 Q80 117 56 107 Q30 96 35 65Z",ears:"M38 62 Q31 31 39 29 Q50 27 65 42 M95 42 Q110 27 121 29 Q129 31 122 62",tail:"M110 118 Q148 122 141 95 Q135 83 128 90",body:"M30 119 Q29 98 52 90 L108 90 Q131 98 130 119 Q80 137 30 119Z"},
  "cat:ragdoll":{coat:"#e6dcd4",light:"#fff5e9",dark:"#858294",eye:"#64b8de",ear:"#bfa7b2",fur:"long",pattern:"points",head:"M39 64 L34 76 46 80 40 91 57 93 58 102 80 110 102 102 103 93 120 91 114 80 126 76 121 64 Q119 38 80 37 Q41 38 39 64Z",ears:"M45 65 L40 23 Q42 18 49 24 L69 42 M91 42 L111 24 Q118 18 120 24 L115 65",tail:"M107 119 Q151 133 147 96 Q143 78 129 80 Q119 88 129 101",body:"M32 119 L27 108 40 101 34 93 58 87 102 87 126 93 120 101 133 108 128 119 Q80 137 32 119Z"},
  "cat:russian-blue":{coat:"#7c91a0",light:"#b4c5cc",dark:"#506878",eye:"#85b45d",ear:"#ad97a0",fur:"short",pattern:"solid",head:"M44 61 Q44 39 80 36 Q116 39 116 61 Q120 79 106 93 Q92 105 80 106 Q68 105 54 93 Q40 79 44 61Z",ears:"M47 63 L34 20 Q32 13 40 17 L70 40 M90 40 L120 17 Q128 13 126 20 L113 63",tail:"M105 120 Q146 129 143 100 Q139 86 132 91",body:"M47 120 Q43 100 63 89 L97 89 Q117 100 113 120 Q80 133 47 120Z"},
  "cat:birman":{coat:"#e6caa6",light:"#fff5e6",dark:"#735c50",eye:"#5ab2da",ear:"#ba8e87",fur:"long",pattern:"points",head:"M43 64 L38 76 47 82 44 92 60 99 80 110 100 99 116 92 113 82 122 76 117 64 Q113 39 80 39 Q47 39 43 64Z",ears:"M48 65 L43 27 Q46 21 52 26 L70 43 M90 43 L108 26 Q114 21 117 27 L112 65",tail:"M107 119 Q151 132 145 98 Q141 78 129 81 Q120 92 129 104",body:"M36 121 L30 108 43 102 40 92 59 89 101 89 120 92 117 102 130 108 124 121 Q80 137 36 121Z",mittens:true},
  "cat:siberian":{coat:"#9e826b",light:"#efdfc7",dark:"#655044",eye:"#87ad62",ear:"#c6a096",fur:"ruff",pattern:"tabby",head:"M35 62 L32 75 42 81 36 90 54 95 53 102 80 113 107 102 106 95 124 90 118 81 128 75 125 62 Q120 37 80 36 Q40 37 35 62Z",ears:"M43 63 L37 22 Q40 15 47 22 L70 40 M90 40 L113 22 Q120 15 123 22 L117 63",tail:"M108 119 Q155 132 149 96 Q145 72 132 76 Q117 84 128 102",body:"M25 120 L22 109 33 101 28 91 56 88 104 88 132 91 127 101 138 109 135 120 Q80 140 25 120Z"},
  "cat:norwegian-forest":{coat:"#a69b8e",light:"#fff3e0",dark:"#665e57",eye:"#91a75e",ear:"#c6a198",fur:"ruff",pattern:"bicolour",head:"M39 58 L32 70 44 80 38 89 55 92 60 103 80 113 100 103 105 92 122 89 116 80 128 70 121 58 Q114 35 80 37 Q46 35 39 58Z",ears:"M44 60 L31 17 L35 8 L42 15 L70 40 M90 40 L118 15 L125 8 L129 17 L116 60",tail:"M105 120 Q154 136 150 95 Q145 70 132 74 Q116 86 128 101",body:"M30 122 L25 108 37 101 32 90 57 87 103 87 128 90 123 101 135 108 130 122 Q80 140 30 122Z",tufts:true},
  "cat:abyssinian":{coat:"#b26d40",light:"#e6b987",dark:"#694331",eye:"#b2ad53",ear:"#d39d8d",fur:"short",pattern:"ticked",head:"M46 61 Q45 40 80 38 Q115 40 114 61 Q117 81 103 93 Q80 110 57 93 Q43 81 46 61Z",ears:"M48 65 L28 22 Q26 14 35 17 L70 42 M90 42 L125 17 Q134 14 132 22 L112 65",tail:"M104 121 Q150 134 141 100 Q137 92 130 89",body:"M49 120 Q44 101 62 89 L98 89 Q116 101 111 120 Q80 133 49 120Z"},
  "cat:burmese":{coat:"#795747",light:"#b28a70",dark:"#4e362e",eye:"#e3b751",ear:"#ae827c",fur:"short",pattern:"solid",head:"M40 62 Q39 39 80 38 Q121 39 120 62 Q125 85 108 100 Q80 114 52 100 Q35 85 40 62Z",ears:"M44 63 L39 27 Q39 22 47 26 L68 42 M92 42 L113 26 Q121 22 121 27 L116 63",tail:"M108 120 Q146 130 142 103 Q138 90 129 92",body:"M40 120 Q34 101 57 90 L103 90 Q126 101 120 120 Q80 135 40 120Z"},
  "cat:tonkinese":{coat:"#b7a18a",light:"#e4d4bd",dark:"#796960",eye:"#59b6af",ear:"#b99292",fur:"short",pattern:"points",head:"M44 60 Q43 39 80 38 Q117 39 116 60 Q119 82 104 96 Q80 111 56 96 Q41 82 44 60Z",ears:"M47 64 L35 22 Q34 16 42 20 L69 41 M91 41 L118 20 Q126 16 125 22 L113 64",tail:"M106 121 Q149 130 142 101 Q137 88 130 92",body:"M46 120 Q40 100 62 89 L98 89 Q120 100 114 120 Q80 133 46 120Z"},
  "cat:turkish-angora":{coat:"#f6f1e6",light:"#fffdf8",dark:"#b7afa6",eye:"#80b4c7",ear:"#d9a7a2",fur:"long",pattern:"solid",head:"M43 62 L37 73 48 81 43 90 60 98 80 110 100 98 117 90 112 81 123 73 117 62 Q113 37 80 37 Q47 37 43 62Z",ears:"M46 63 L35 16 Q36 10 43 15 L70 40 M90 40 L117 15 Q124 10 125 16 L114 63",tail:"M104 118 Q152 138 151 94 Q147 67 132 73 Q114 85 127 102",body:"M38 121 L32 110 43 101 40 92 60 87 100 87 120 92 117 101 128 110 122 121 Q80 136 38 121Z"},
};
export function hasCatPortrait(breedId:string):boolean{return Object.prototype.hasOwnProperty.call(ART,breedId);}
export function CatPortrait({breedId,name,className="",previewCoat}:{breedId:string;name:string;className?:string;previewCoat?:string}){
  if(!hasCatPortrait(breedId))return null;
  const base=ART[breedId];
  const preview=getCatCoatPreview(breedId,previewCoat);
  const a=preview?{...base,coat:preview.coat,light:base.pattern==="bicolour"||base.mittens?base.light:preview.light,dark:preview.dark}:base;
  const edge={stroke:a.dark,strokeWidth:1.8,strokeLinejoin:"round" as const,strokeLinecap:"round" as const};
  const points=a.pattern==="points";
  return <svg viewBox="0 0 160 144" role="img" aria-label={name+(preview?" — "+preview.label+" coat preview":" illustrative breed portrait")} className={"aspect-square w-full rounded-md bg-muted/30 "+className}>
    <rect width="160" height="144" rx="12" fill="#e1e4e9"/>
    <ellipse cx="80" cy="130" rx="62" ry="7" fill="#b6bec9" opacity=".65"/>
    <path d={a.tail} fill="none" stroke={a.dark} strokeWidth={a.fur==="short"?11:20} strokeLinecap="round"/>
    <path d={a.tail} fill="none" stroke={points?a.dark:a.coat} strokeWidth={a.fur==="short"?8:16} strokeLinecap="round"/>
    <path d={a.body} fill={a.coat} {...edge}/>
    {a.fur!=="short"&&<path d="M49 95 L61 99 58 106 69 105 80 118 91 105 102 106 99 99 111 95 Q80 88 49 95Z" fill={a.light}/>}
    {a.pattern==="bicolour"&&<path d="M57 91 Q80 100 103 91 L96 123 Q80 132 64 123Z" fill={a.light}/>}
    <ellipse cx="60" cy="123" rx="13" ry="7" fill={a.mittens?a.light:points?a.dark:a.coat} {...edge}/>
    <ellipse cx="100" cy="123" rx="13" ry="7" fill={a.mittens?a.light:points?a.dark:a.coat} {...edge}/>
    <path d={a.ears} fill={points?a.dark:a.coat} {...edge}/>
    <path d="M46 49 L46 31 61 46Z M114 49 L114 31 99 46Z" fill={a.ear}/>
    <path d={a.head} fill={a.coat} {...edge}/>
    {points&&<path d="M80 49 Q92 53 98 64 Q112 64 109 81 Q106 99 80 103 Q54 99 51 81 Q48 64 62 64 Q68 53 80 49Z" fill={a.dark}/>}
    {a.pattern==="tabby"&&<g fill="none" stroke={a.dark} strokeWidth="3" strokeLinecap="round"><path d="M63 48 L71 55 80 48 89 55 97 48 M80 56 V65 M47 67 L58 71 M113 67 L102 71 M46 77 L56 80 M114 77 L104 80"/></g>}
    {a.pattern==="ticked"&&<g fill="none" stroke={a.dark} strokeWidth="2" strokeLinecap="round"><path d="M67 47 L73 53 M80 45 V53 M93 47 L87 53 M48 64 L57 67 M112 64 L103 67 M50 74 L57 76 M110 74 L103 76"/></g>}
    {a.pattern==="tortoiseshell"&&<><path d="M44 65 Q44 44 68 41 L75 65 Q62 79 43 78Z" fill={a.dark}/><path d="M96 44 Q117 48 120 72 L103 81 Q89 67 96 44Z" fill={a.light}/></>}
    {a.pattern==="bicolour"&&<path d="M80 48 L91 70 Q111 90 101 99 Q80 113 59 99 Q49 90 69 70Z" fill={a.light}/>}
    {[64,96].map(x=><g key={x}><path d={`M${x-10} 73 Q${x} 62 ${x+10} 73 Q${x} 83 ${x-10} 73Z`} fill={a.eye} stroke="#38383a" strokeWidth="1.1"/><ellipse cx={x} cy="73" rx="2.7" ry="6" fill="#24242a"/><circle cx={x-2.5} cy="70.5" r="1.5" fill="#fff"/></g>)}
    <ellipse cx="72" cy="91" rx="10" ry="7" fill={points?a.dark:a.light}/><ellipse cx="88" cy="91" rx="10" ry="7" fill={points?a.dark:a.light}/>
    <path d="M74 85 Q80 82 86 85 L80 91Z" fill="#ae7980"/>
    <path d="M80 91 V94 Q74 99 70 94 M80 94 Q86 99 90 94" stroke={points?"#e0c7b6":a.dark} strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <g stroke={points?"#e0c7b6":a.dark} strokeWidth="1" opacity=".65" strokeLinecap="round"><path d="M64 89 L39 83 M64 93 L38 94 M96 89 L121 83 M96 93 L122 94"/></g>
    {a.tufts&&<path d="M40 22 L35 9 M120 22 L125 9" stroke={a.dark} strokeWidth="1.8" strokeLinecap="round"/>}
  </svg>;
}
