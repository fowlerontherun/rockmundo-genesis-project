import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {useCharacterEquipment} from '@/hooks/useEquipmentStore';
import {useVipStatus} from '@/hooks/useVipStatus';
import {equipmentRefKey,projectOwnedInstruments} from './ownedInstruments';
import {activeVipSubscription,parsePreferences,preferenceStorageKey} from './songInstrumentPreferences';
import {buildEquipmentManifest,type ManifestRow} from './equipmentManifest';
import {buildPersonalHandoverPreview} from './personalHandoverPreview';
import {DEFAULT_LIVE_GIG_CONFIG} from '@/utils/gigLive';
import type {SetlistScope} from './setlistArrangementPlan';

export function SetlistEquipmentManifest({scope,rows,originalSongIds,name}:{scope:SetlistScope;rows:readonly ManifestRow[];originalSongIds:readonly string[];name:(id:string)=>string}){
 const [open,setOpen]=useState(false);
 const inventory=useCharacterEquipment(open?scope.profileId:null);
 const status=useVipStatus(open);
 const vip=!status.isError&&status.data?.isVip===true&&activeVipSubscription(status.data.subscription);
 const manifest=open?buildEquipmentManifest(rows,scope.profileId,inventory.isSuccess&&!inventory.isError?projectOwnedInstruments(scope.profileId,inventory.data??[]):undefined,(songId,variant)=>{
   if(!originalSongIds.includes(songId))return undefined;
   try{return parsePreferences(localStorage.getItem(preferenceStorageKey({profileId:scope.profileId,bandId:scope.bandId,songId},variant)));}catch{return undefined;}
 },vip):null;
 const handovers=manifest?buildPersonalHandoverPreview(rows,manifest.requirements,scope.profileId,DEFAULT_LIVE_GIG_CONFIG.transitionSeconds*1000):[];
 return <section className="space-y-2 rounded-lg border p-3" aria-label="Setlist equipment manifest">
   <Button type="button" size="sm" variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Hide':'Preview'} equipment packing list</Button>
   {manifest&&<>
     <p className="text-xs text-muted-foreground">Planning only, based on saved device arrangements and roster suggestions. Nothing is reserved, packed, transported or booked by this preview.</p>
     {inventory.isLoading&&<p className="text-xs">Checking your inventory…</p>}
     {inventory.isError&&<p className="text-xs">Inventory unavailable. <Button type="button" variant="outline" size="sm" onClick={()=>void inventory.refetch()}>Retry</Button></p>}
     {status.isError&&<p className="text-xs text-muted-foreground">VIP status unavailable; automatic gear suggestions only.</p>}
     <div className="space-y-1">
       <h4 className="text-sm font-semibold">My packing list · {manifest.packing.length} owned instrument{manifest.packing.length===1?'':'s'}</h4>
       {manifest.packing.map(entry=><div key={equipmentRefKey(entry.item.ref)} className="rounded border p-2 text-sm">
         <p className="font-medium">{entry.item.name} · #{entry.item.ref.id.slice(-6)}</p>
         <p className="text-xs text-muted-foreground">{entry.item.condition}% condition · {entry.occurrenceIds.length} song occurrence{entry.occurrenceIds.length===1?'':'s'}</p>
         <p className="text-xs">{entry.titles.join(', ')}</p>
       </div>)}
       {!manifest.packing.length&&<p className="text-xs text-muted-foreground">No owned instrument has been resolved in this preview.</p>}
     </div>
     {manifest.requirements.filter(r=>r.status!=='other_musician'&&(r.status!=='owned_preview'||r.preferenceUnavailable)).map(r=><p key={JSON.stringify([r.occurrenceId,r.performerId,r.role])} className="text-xs text-destructive">{r.title} · {r.role}: {r.status==='inventory_unverified'?'Inventory not verified':r.status==='provided_required'?'Provided equipment required (not reserved)':'Saved preference unavailable; fallback suggested'}{r.preferenceUnavailable&&r.status!=='owned_preview'?' · saved preference unavailable':''}</p>)}
     <div className="space-y-1">
       <h4 className="text-sm font-semibold">Other musicians' requirements</h4>
       {manifest.otherRoleRequirements.map((r,i)=><p key={i} className="text-xs">{name(r.performerId)} · {r.role} · {r.occurrences} song occurrence{r.occurrences===1?'':'s'} (equipment not verified)</p>)}
       {!manifest.otherRoleRequirements.length&&<p className="text-xs text-muted-foreground">No additional instrumental roles in valid plans.</p>}
     </div>
     <details className="rounded border p-2 space-y-2">
       <summary className="cursor-pointer text-sm font-medium">My estimated instrument change cues</summary>
       <p className="text-xs text-muted-foreground">Illustrative serial cues within the default {DEFAULT_LIVE_GIG_CONFIG.transitionSeconds}s transition. Actual show windows, equipment arrival and roadie availability are not verified. Other musicians and encore breaks are excluded.</p>
       {handovers.map(({from,to,schedule})=><div key={schedule.window.id} className="rounded border p-2 text-xs space-y-1">
         <p className="font-medium">{from.title} → {to.title}</p>
         {schedule.status==='scheduled'?(schedule.cues.length?<><p>Estimated {Number(schedule.requiredMs)/1000}s of the default window</p>{schedule.cues.map(cue=><p key={cue.id}>{cue.startMs/1000}–{cue.endMs/1000}s · {cue.action.replace(/_/g,' ')} · {cue.role}</p>)}</>:<p>No physical instrument change in this preview.</p>):<p className="text-destructive">{schedule.status==='insufficient_window'?'Estimated cues exceed the available window; review the arrangement.':schedule.status==='unresolved_equipment'?'Exact instruments unresolved; no handover estimated.':'Arrangement needs review.'}</p>}
       </div>)}
       {!handovers.length&&<p className="text-xs text-muted-foreground">No adjacent personal instrument parts to compare.</p>}
     </details>
     {!!manifest.skippedOccurrences.length&&<p className="text-xs text-destructive">{manifest.skippedOccurrences.length} arrangement(s) need review before equipment can be planned.</p>}
     <p className="text-xs text-muted-foreground">Use the existing travel and Tour HQ tools to arrange transport. VIP Concierge currently books eligible player journeys, not instrument shipments. Equipment transport status remains unverified.</p>
   </>}
 </section>;
}
