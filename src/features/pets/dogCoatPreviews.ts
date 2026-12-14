/** Illustrative palettes only, not genetic possibilities or breed certification.
 * White, spotted and tricolour breeds retain their characteristic pattern.
 */
type Palette={label:string;coat:string;light:string;dark:string;earColour?:string;tan?:string};
const general={
  black:{label:"Black",coat:"#39373e",light:"#77717a",dark:"#25242a"},
  chocolate:{label:"Chocolate",coat:"#79523e",light:"#bd9475",dark:"#50382e"},
  cream:{label:"Cream",coat:"#e7d4b2",light:"#fff1db",dark:"#ad9578"},
  red:{label:"Red-brown",coat:"#b46f40",light:"#e9ba88",dark:"#81482d"},
} satisfies Record<string,Palette>;
const golden={
  pale:{label:"Pale gold",coat:"#e7cea0",light:"#fff0ce",dark:"#ad9163"},
  honey:{label:"Honey gold",coat:"#d9ab60",light:"#f6db9f",dark:"#98713c"},
  gold:{label:"Rich gold",coat:"#c18e45",light:"#efd099",dark:"#8e612f"},
  deep:{label:"Deep gold",coat:"#b68143",light:"#e3bd81",dark:"#84582e"},
} satisfies Record<string,Palette>;
const whites={
  ivory:{label:"Ivory",coat:"#f7f0df",light:"#fffaf0",dark:"#c1b8a7"},
  cool:{label:"Cool white",coat:"#f0f3f5",light:"#fffefe",dark:"#b4c0c9"},
  warm:{label:"Warm white",coat:"#f5ead7",light:"#fff7e6",dark:"#c5b79f"},
  snow:{label:"Snow white",coat:"#f9f8f3",light:"#ffffff",dark:"#c7c9c7"},
} satisfies Record<string,Palette>;
const blaze={
  black:{label:"Black and white",coat:"#33333a",light:"#fff4e5",dark:"#24232a"},
  red:{label:"Red and white",coat:"#a65d39",light:"#fff6e8",dark:"#77412e"},
  blue:{label:"Blue-grey and white",coat:"#8194a6",light:"#f7f8f5",dark:"#536675"},
  sable:{label:"Sable and white",coat:"#ba955e",light:"#fff0db",dark:"#80613f"},
} satisfies Record<string,Palette>;
const patched={
  black:{label:"Black patches",coat:"#f6f1e6",light:"#fff9ee",dark:"#35343a",earColour:"#35343a"},
  liver:{label:"Liver patches",coat:"#f5eddd",light:"#fff6e7",dark:"#78503d",earColour:"#78503d"},
  tan:{label:"Tan patches",coat:"#f7f1e4",light:"#fff9ed",dark:"#b5804d",earColour:"#b5804d"},
  brown:{label:"Brown patches",coat:"#efe7d9",light:"#fff3e3",dark:"#92664a",earColour:"#92664a"},
} satisfies Record<string,Palette>;
const spotted={
  black:{label:"Black spots",coat:"#f8f5ed",light:"#fffdf7",dark:"#26262b"},
  softblack:{label:"Soft black spots",coat:"#f5f1e9",light:"#fffcf4",dark:"#45434a"},
  liver:{label:"Liver spots",coat:"#fbf5ea",light:"#fffaf0",dark:"#744b39"},
  deepliver:{label:"Deep liver spots",coat:"#f8f3e8",light:"#fffbf0",dark:"#593d32"},
} satisfies Record<string,Palette>;
const bernese={
  amber:{label:"Amber tan markings",coat:"#303137",light:"#fff1e0",dark:"#23242a",tan:"#c68a4d"},
  rust:{label:"Rust tan markings",coat:"#2c2d33",light:"#fff4e4",dark:"#202127",tan:"#ac6539"},
  copper:{label:"Copper tan markings",coat:"#35353a",light:"#fff3e6",dark:"#27272c",tan:"#ba7343"},
  golden:{label:"Golden tan markings",coat:"#323238",light:"#fdf3e3",dark:"#25262b",tan:"#d09b5d"},
} satisfies Record<string,Palette>;
const beagle={
  gold:{label:"Golden tan tricolour",coat:"#d4a366",light:"#fff3e0",dark:"#363238",earColour:"#c18a4e"},
  copper:{label:"Copper tan tricolour",coat:"#b96e41",light:"#fff0df",dark:"#3c3030",earColour:"#a76037"},
  pale:{label:"Pale tan tricolour",coat:"#ddba83",light:"#fff5e6",dark:"#51433d",earColour:"#c9a06c"},
  deep:{label:"Deep tan tricolour",coat:"#a87348",light:"#f9e8d2",dark:"#302d31",earColour:"#93613d"},
} satisfies Record<string,Palette>;
const saddle={
  tan:{label:"Tan and dark mask",coat:"#c69a63",light:"#e8c28c",dark:"#343036"},
  red:{label:"Red and dark mask",coat:"#b77548",light:"#e4ad79",dark:"#2d2c32"},
  sable:{label:"Sable and dark mask",coat:"#a58b6c",light:"#d5bb93",dark:"#51463d"},
  fawn:{label:"Fawn and dark mask",coat:"#dcc39c",light:"#f4e0bc",dark:"#5a5049"},
} satisfies Record<string,Palette>;
export function dogCoatOptions(breedId:string):Readonly<Record<string,Palette>>{
  switch(breedId){
    case "dog:golden-retriever":return golden;
    case "dog:bichon":case "dog:samoyed":return whites;
    case "dog:border-collie":case "dog:greyhound":case "dog:shetland-sheepdog":return blaze;
    case "dog:whippet":case "dog:springer-spaniel":case "dog:jack-russell":case "dog:papillon":case "dog:mixed":return patched;
    case "dog:dalmatian":return spotted;
    case "dog:bernese":return bernese;
    case "dog:beagle":return beagle;
    case "dog:german-shepherd":case "dog:great-dane":return saddle;
    case "dog:labrador":case "dog:poodle":case "dog:cocker-spaniel":case "dog:chihuahua":return general;
    default:return {};
  }
}
export function getDogCoatPreview(breedId:string,id:unknown):Palette|undefined{
  const choices=dogCoatOptions(breedId);
  return typeof id==="string"&&Object.prototype.hasOwnProperty.call(choices,id)?choices[id]:undefined;
}
