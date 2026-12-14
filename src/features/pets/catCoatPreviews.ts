/** Catalogue illustration palettes, not breed certification or inherited traits.
 * Restrict Russian Blue previews to blue shades and retain colourpoint structure.
 */
type Palette={label:string;coat:string;light:string;dark:string};
const GENERAL={
  silver:{label:"Silver-grey",coat:"#aeb5bd",light:"#e5e9eb",dark:"#626b76"},
  ginger:{label:"Ginger",coat:"#c98545",light:"#f4d6a8",dark:"#92562d"},
  chocolate:{label:"Chocolate",coat:"#80604e",light:"#c3a18a",dark:"#50372e"},
  cream:{label:"Cream",coat:"#e7d7b8",light:"#fff2dc",dark:"#a69378"},
} satisfies Record<string,Palette>;
const POINTS={
  seal:{label:"Seal point",coat:"#e6d2b5",light:"#f9eddb",dark:"#49352e"},
  blue:{label:"Blue point",coat:"#e1e4e4",light:"#f4f5f2",dark:"#617183"},
  chocolate:{label:"Chocolate point",coat:"#f0e1cb",light:"#fff2e2",dark:"#84604a"},
  lilac:{label:"Lilac point",coat:"#eee8e6",light:"#fff8f3",dark:"#b5a1a9"},
} satisfies Record<string,Palette>;
const RUSSIAN_BLUE={
  light:{label:"Light blue",coat:"#9baebb",light:"#d0dce1",dark:"#677d8c"},
  silver:{label:"Silver blue",coat:"#8fa4b2",light:"#c4d5df",dark:"#566e80"},
  medium:{label:"Medium blue",coat:"#71899b",light:"#a7bbc9",dark:"#465f72"},
  deep:{label:"Deep blue",coat:"#5d7384",light:"#98afbe",dark:"#3d5365"},
} satisfies Record<string,Palette>;
const ABYSSINIAN={
  ruddy:{label:"Ruddy",coat:"#a9683c",light:"#e3b182",dark:"#69402e"},
  sorrel:{label:"Sorrel",coat:"#c47e4b",light:"#f0c49c",dark:"#8d5033"},
  blue:{label:"Blue",coat:"#8b959f",light:"#d2c6b5",dark:"#58616e"},
  fawn:{label:"Fawn",coat:"#c6ab94",light:"#f2dec6",dark:"#967c68"},
} satisfies Record<string,Palette>;
const TORTIE={
  classic:{label:"Black and ginger tortie",coat:"#b87740",light:"#dcad6f",dark:"#393237"},
  dilute:{label:"Blue and cream tortie",coat:"#a1a9b4",light:"#e7d1ac",dark:"#647487"},
  chocolate:{label:"Chocolate and ginger tortie",coat:"#a67551",light:"#dfab70",dark:"#644339"},
  lilac:{label:"Lilac and cream tortie",coat:"#b7a7ad",light:"#f0d9b5",dark:"#8e7d89"},
} satisfies Record<string,Palette>;
export function catCoatOptions(breedId:string):Readonly<Record<string,Palette>>{
  switch(breedId){
    case "cat:siamese":case "cat:ragdoll":case "cat:birman":case "cat:tonkinese":return POINTS;
    case "cat:russian-blue":return RUSSIAN_BLUE;
    case "cat:abyssinian":return ABYSSINIAN;
    case "cat:domestic-longhair":return TORTIE;
    case "cat:domestic-shorthair":case "cat:maine-coon":case "cat:british-shorthair":case "cat:siberian":case "cat:norwegian-forest":case "cat:burmese":case "cat:turkish-angora":return GENERAL;
    default:return {};
  }
}
export function getCatCoatPreview(breedId:string,id:unknown):Palette|undefined{
  const choices=catCoatOptions(breedId);
  return typeof id==="string"&&Object.prototype.hasOwnProperty.call(choices,id)?choices[id]:undefined;
}
