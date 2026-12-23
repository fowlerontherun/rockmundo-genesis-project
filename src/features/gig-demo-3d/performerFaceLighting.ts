import * as T from 'three';

export type AvatarSurface='skin'|'eye'|'hair'|'cornea';

/** The assembly tags ambiguous head materials (e.g. White and Brown).
 * Legacy rigs can still use unambiguous names. Never classify garments by colour. */
export function performerSurface(material:T.MeshStandardMaterial,meshName:string):AvatarSurface|null{
  if(meshName.endsWith('-cornea') && material instanceof T.MeshPhysicalMaterial && material.transparent)return 'cornea';
  const tagged=material.userData.avatarSurface;
  if(tagged==='skin'||tagged==='eye'||tagged==='hair')return tagged;
  const name=material.name.toLowerCase();
  if(/brow|lash|lid|earring|tattoo/.test(name))return null;
  if(/skin/.test(name))return 'skin';
  if(/iris|pupil|sclera/.test(name))return 'eye';
  if(/hair/.test(name))return 'hair';
  return null;
}

/** Retain subtle optical highlights without changing player-selected colours,
 * roughness maps, skin details, transparency or direct lighting. */
export function performerReflection(surface:AvatarSurface,ambient:number){
  const base=Number.isFinite(ambient)?Math.max(0,Math.min(1,ambient)):.28;
  const target=surface==='cornea' ? .52:surface==='eye' ? .43:surface==='skin' ? .37:.35;
  return Math.max(base,Math.min(base+.24,target));
}
