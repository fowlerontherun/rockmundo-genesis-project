import type { ArrangementDraft } from './arrangementDraft';
import { equipmentRefKey, type OwnedInstrument } from './ownedInstruments';
import { previewPreference, emptyPreferences, type SongInstrumentPreferences } from './songInstrumentPreferences';
import type { SetlistOccurrence, OccurrenceDraft } from './setlistArrangementPlan';
import { resolveRosterRole } from './rosterCapabilities';

export type ManifestRow={item:SetlistOccurrence;choice:OccurrenceDraft|null;issues:readonly string[]};
export type ManifestRequirement={occurrenceId:string;songId:string;title:string;performerId:string;role:string;variant:ArrangementDraft['variant'];status:'owned_preview'|'provided_required'|'inventory_unverified'|'other_musician';item:OwnedInstrument|null;preferenceUnavailable:boolean;};
export function buildEquipmentManifest(
 rows:readonly ManifestRow[],profileId:string,inventory:readonly OwnedInstrument[]|undefined,
 preferences:(songId:string,variant:ArrangementDraft['variant'])=>SongInstrumentPreferences|undefined,vip:boolean,
){
 const requirements:ManifestRequirement[]=[];
 const skippedOccurrences:string[]=[];
 const packing=new Map<string,{item:OwnedInstrument;occurrenceIds:string[];titles:string[]}>();
 const seen=new Set<string>();
 for(const row of rows){
   if(!row.item.songId)continue;
   if(seen.has(row.item.id))throw Error('duplicate_manifest_occurrence');
   seen.add(row.item.id);
   const draft=row.choice?.draft;
   if(row.issues.length||!draft||draft.plan.songId!==row.item.songId||draft.variant==='studio'||!draft.plan.parts.length){
     skippedOccurrences.push(row.item.id);continue;
   }
   for(const part of draft.plan.parts){
     if(part.kind!=='instrument')continue;
     const own=part.performerId===profileId;
     const resolved=own&&inventory!==undefined?previewPreference(preferences(row.item.songId,draft.variant)??emptyPreferences(),profileId,part.role,inventory,vip):null;
     const item=resolved?.item??null;
     requirements.push({occurrenceId:row.item.id,songId:row.item.songId,title:row.item.title,performerId:part.performerId,role:part.role,variant:draft.variant,status:!own?'other_musician':!resolved?'inventory_unverified':item?'owned_preview':'provided_required',item,preferenceUnavailable:resolved?.preferenceUnavailable??false});
     if(item){
       const key=equipmentRefKey(item.ref);
       const entry=packing.get(key)??{item,occurrenceIds:[],titles:[]};
       if(!entry.occurrenceIds.includes(row.item.id)){entry.occurrenceIds.push(row.item.id);entry.titles.push(row.item.title);}
       packing.set(key,entry);
     }
   }
 }
 const others=new Map<string,{performerId:string;role:string;occurrences:number}>();
 for(const r of requirements.filter(r=>r.status==='other_musician')){
   // These are role requirements, not a count of distinct physical objects.
   const key=JSON.stringify([r.performerId,resolveRosterRole(r.role)?.instrumentId??r.role]);
   const entry=others.get(key)??{performerId:r.performerId,role:r.role,occurrences:0};
   entry.occurrences++;others.set(key,entry);
 }
 return {requirements,packing:[...packing.values()],otherRoleRequirements:[...others.values()],skippedOccurrences};
}
