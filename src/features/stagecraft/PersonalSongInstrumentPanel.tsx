import {useState} from 'react';
import {useVipStatus} from '@/hooks/useVipStatus';
import {useCharacterEquipment} from '@/hooks/useEquipmentStore';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {ARRANGEMENT_VARIANTS,type ArrangementVariant,type DraftScope} from './arrangementDraft';
import {compatibleOwnedInstruments,equipmentRefKey,projectOwnedInstruments,type OwnedInstrument} from './ownedInstruments';
import {activeVipSubscription,changePreference,emptyPreferences,parsePreferences,preferenceForRole,preferenceStorageKey,previewPreference,type SongInstrumentPreferences} from './songInstrumentPreferences';

type Props={scope:DraftScope;roles:readonly string[]};
const names:Record<ArrangementVariant,string>={studio:'Studio',live:'Live',acoustic:'Acoustic / alternative'};
function PreferenceEditor({scope,roles,variant,items,vip}:{scope:DraftScope;roles:readonly string[];variant:ArrangementVariant;items:readonly OwnedInstrument[];vip:boolean}){
  const key=preferenceStorageKey(scope,variant);
  const [prefs,setPrefs]=useState<SongInstrumentPreferences>(()=>{try{return parsePreferences(localStorage.getItem(key));}catch{return emptyPreferences();}});
  const [message,setMessage]=useState('');
  const setChoice=(role:string,value:string)=>{
    if(!vip)return;
    try{
      const item=value?items.find(i=>equipmentRefKey(i.ref)===value):null;
      if(value&&!item)throw Error('instrument_unavailable');
      const next=changePreference(prefs,scope.profileId,role,item?.ref??null,roles,items,vip);
      localStorage.setItem(key,JSON.stringify(next));
      setPrefs(next);
      setMessage('Personal instrument preference saved on this device.');
    }catch{setMessage('Could not save the preference. Refresh your inventory and try again.');}
  };
  return <div className="space-y-3">
    {roles.map(role=>{
      const compatible=compatibleOwnedInstruments(scope.profileId,role,items);
      const eligible=compatible.filter(i=>i.condition!==null&&i.condition>0);
      const pref=preferenceForRole(prefs,role);
      const value=pref?equipmentRefKey(pref):'';
      const missing=!!pref&&!eligible.some(i=>equipmentRefKey(i.ref)===value);
      const preview=previewPreference(prefs,scope.profileId,role,items,vip);
      return <div key={role} className="rounded-md border p-2 space-y-1">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{role}</span>
          <select className="block w-full rounded-md border bg-background p-2 text-sm" value={value} disabled={!vip} onChange={e=>setChoice(role,e.target.value)}>
            <option value="">Automatic / no exact preference</option>
            {missing&&<option value={value} disabled>Saved instrument unavailable</option>}
            {eligible.map(i=><option key={equipmentRefKey(i.ref)} value={equipmentRefKey(i.ref)}>{i.name} · {i.condition}% condition · #{i.ref.id.slice(-6)}</option>)}
          </select>
        </label>
        {missing&&<p className="text-xs text-destructive">The saved instrument is no longer usable. Your preference has not been silently changed.</p>}
        <p className="text-xs text-muted-foreground">Preview: {preview.item?preview.item.name:'Provided equipment required'}{preview.status==='preferred'?' (preferred)':preview.status==='provided_required'?' (not reserved)':' (automatic fallback)'}</p>
      </div>;
    })}
    {!roles.length&&<p className="text-sm text-muted-foreground">No eligible instrument roles in your current roster.</p>}
    {message&&<p role="status" className="text-xs text-muted-foreground">{message}</p>}
  </div>;
}
export function PersonalSongInstrumentPanel({scope,roles}:Props){
  const status=useVipStatus();
  const vip=!status.isError&&status.data?.isVip===true&&activeVipSubscription(status.data.subscription);
  const inventory=useCharacterEquipment(vip?scope.profileId:null);
  const [variant,setVariant]=useState<ArrangementVariant>('live');
  return <section aria-label="Personal song instruments" className="space-y-3 rounded-lg border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">My instrument preferences</h3><Badge variant="outline">VIP</Badge>
    </div>
    <p className="text-xs text-muted-foreground">Choose your own exact instrument per song, arrangement variant and role. This is a device-only planning preference, not an equipment reservation or confirmed recording/gig assignment. It does not affect quality or XP.</p>
    {status.isLoading?<p className="text-xs">Checking VIP status…</p>:status.isError?<p className="text-xs">VIP status unavailable. Preferences are not active.</p>:!vip?<p className="text-sm text-muted-foreground">Active VIP membership is required to edit exact instrument preferences. Existing saved choices are retained when membership expires.</p>:<>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Instrument preference variant">
        {ARRANGEMENT_VARIANTS.map(v=><Button key={v} type="button" size="sm" variant={v===variant?'default':'outline'} aria-pressed={v===variant} onClick={()=>setVariant(v)}>{names[v]}</Button>)}
      </div>
      {inventory.isLoading?<p className="text-xs">Loading your instruments…</p>:inventory.isError?<div className="text-xs">Inventory unavailable. <Button type="button" size="sm" variant="outline" onClick={()=>void inventory.refetch()}>Retry</Button></div>:
      <PreferenceEditor key={preferenceStorageKey(scope,variant)} scope={scope} roles={roles} variant={variant} items={projectOwnedInstruments(scope.profileId,inventory.data??[])} vip={vip}/>}
    </>}
  </section>;
}
