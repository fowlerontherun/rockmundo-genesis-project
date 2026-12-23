import type { ArrangementVariant, DraftScope } from './arrangementDraft';
import type { EquipmentRef } from './performancePlan';
import { compatibleOwnedInstruments, equipmentRefKey, suggestOwnedInstrument, type OwnedInstrument } from './ownedInstruments';
import { resolveRosterRole } from './rosterCapabilities';

export type InstrumentPreference = Readonly<{role:string;equipment:EquipmentRef}>;
export type SongInstrumentPreferences = Readonly<{version:1;preferences:readonly InstrumentPreference[]}>;
export const emptyPreferences=():SongInstrumentPreferences=>({version:1,preferences:[]});
const normalize=(role:string)=>role.trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
export const preferenceStorageKey=(scope:DraftScope,variant:ArrangementVariant)=>
  'rockmundo:stagecraft:personal-equipment:v1:'+JSON.stringify([scope.profileId,scope.songId,scope.bandId,variant]);

export function activeVipSubscription(subscription:{status:string;starts_at:string;expires_at:string}|null|undefined,now=Date.now()):boolean {
  return !!subscription && subscription.status==='active' && Date.parse(subscription.starts_at)<=now && Date.parse(subscription.expires_at)>now;
}
function isOwnedRef(ref:unknown):ref is EquipmentRef {
  const r=ref as Partial<EquipmentRef>|null;
  return !!r && (r.source==='catalog_inventory'||r.source==='luthiery') && typeof r.id==='string' && !!r.id.trim() && r.id.length<=200;
}
export function parsePreferences(raw:string|null):SongInstrumentPreferences {
  if(!raw||raw.length>50000)return emptyPreferences();
  try {
    const parsed=JSON.parse(raw);
    if(parsed?.version!==1||!Array.isArray(parsed.preferences)||parsed.preferences.length>100)return emptyPreferences();
    const preferences:InstrumentPreference[]=[];
    const roles=new Set<string>();
    for(const p of parsed.preferences){
      if(!p||typeof p.role!=='string'||p.role.length>200||resolveRosterRole(p.role)?.kind!=='instrument'||!isOwnedRef(p.equipment)||roles.has(normalize(p.role)))return emptyPreferences();
      roles.add(normalize(p.role));
      preferences.push({role:p.role,equipment:{source:p.equipment.source,id:p.equipment.id}});
    }
    return {version:1,preferences};
  }catch{return emptyPreferences();}
}
export function preferenceForRole(preferences:SongInstrumentPreferences,role:string):EquipmentRef|undefined {
  return preferences.preferences.find(p=>normalize(p.role)===normalize(role))?.equipment;
}
/** Only local planning. Caller must have confirmed active character and VIP status.
 * Future booking server must independently authorize every preference. */
export function changePreference(preferences:SongInstrumentPreferences,profileId:string,role:string,ref:EquipmentRef|null,allowedRoles:readonly string[],items:readonly OwnedInstrument[],vip:boolean):SongInstrumentPreferences {
  if(!vip)throw Error('vip_required');
  if(!allowedRoles.some(r=>normalize(r)===normalize(role))||resolveRosterRole(role)?.kind!=='instrument')throw Error('role_unavailable');
  if(ref&&(!isOwnedRef(ref)||!compatibleOwnedInstruments(profileId,role,items).some(i=>equipmentRefKey(i.ref)===equipmentRefKey(ref)&&i.condition!==null&&i.condition>0)))throw Error('instrument_unavailable');
  const remaining=preferences.preferences.filter(p=>normalize(p.role)!==normalize(role));
  return {version:1,preferences:ref?[...remaining,{role,equipment:{source:ref.source,id:ref.id}}]:remaining};
}
/** Expired VIP leaves the saved preference intact but does not activate it. */
export function previewPreference(preferences:SongInstrumentPreferences,profileId:string,role:string,items:readonly OwnedInstrument[],vip:boolean){
  return suggestOwnedInstrument(profileId,role,items,vip?preferenceForRole(preferences,role):undefined);
}
