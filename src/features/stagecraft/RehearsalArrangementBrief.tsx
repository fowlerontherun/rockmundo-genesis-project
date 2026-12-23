import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {supabase} from '@/integrations/supabase/client';
import {useActiveProfile} from '@/hooks/useActiveProfile';
import {useCharacterEquipment} from '@/hooks/useEquipmentStore';
import {useVipStatus} from '@/hooks/useVipStatus';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {ARRANGEMENT_VARIANTS,defaultArrangement,draftStorageKey,parseStoredDraft,type ArrangementVariant,type DraftScope} from './arrangementDraft';
import {loadSharedArrangement,type ArrangementRpc} from './arrangementPersistence';
import {activeVipSubscription,parsePreferences,preferenceStorageKey} from './songInstrumentPreferences';
import {projectOwnedInstruments} from './ownedInstruments';
import {buildRehearsalBrief,type RehearsalBriefSource} from './rehearsalBrief';
import type {RosterMember} from './rosterCapabilities';
type Props={bandId:string;song:{id:string;title?:string|null;band_id?:string|null};durationMinutes:number;personalOnly?:boolean};
type NamedMember=RosterMember&{name:string};
const rpc:ArrangementRpc=(name,args)=>(supabase as any).rpc(name,args);
const labels:Record<ArrangementVariant,string>={live:'Live',studio:'Studio',acoustic:'Acoustic'};
function Brief({scope,songBandId,durationMinutes,personalOnly,roster}:{scope:DraftScope;songBandId?:string|null;durationMinutes:number;personalOnly?:boolean;roster:NamedMember[]}){
  const [variant,setVariant]=useState<ArrangementVariant>('live');
  const [source,setSource]=useState<RehearsalBriefSource>('suggested');
  const [showGear,setShowGear]=useState(false);
  const ownScope=songBandId===scope.bandId;
  const shared=useQuery({queryKey:['stagecraft-rehearsal-shared',scope.profileId,scope.bandId,scope.songId,variant],enabled:ownScope,queryFn:()=>loadSharedArrangement(rpc,scope,variant),retry:false});
  const status=useVipStatus(showGear);
  const vip=showGear&&!status.isError&&status.data?.isVip===true&&activeVipSubscription(status.data.subscription);
  const inventory=useCharacterEquipment(showGear?scope.profileId:null);
  const device=()=>{try{return ownScope?parseStoredDraft(localStorage.getItem(draftStorageKey(scope,variant)),scope,variant):null;}catch{return null;}};
  const local=device();
  const selected=source==='device'&&local?{source:'device' as const,draft:local,revision:null}:source==='shared'&&shared.data?.draft&&!shared.isError?{source:'shared' as const,draft:shared.data.draft,revision:shared.data.revision}:{source:'suggested' as const,draft:defaultArrangement(scope.songId,variant,roster),revision:null};
  const prefs=()=>{try{return parsePreferences(ownScope?localStorage.getItem(preferenceStorageKey(scope,variant)):null);}catch{return parsePreferences(null);}};
  const brief=buildRehearsalBrief({scope,variant,...selected,roster,durationMinutes,preferences:showGear?prefs():undefined,inventory:showGear&&inventory.isSuccess?projectOwnedInstruments(scope.profileId,inventory.data):undefined,vip});
  const parts=personalOnly?brief.parts.filter(p=>p.own):brief.parts;
  return <section className="space-y-2 rounded-lg border p-3" aria-label="Rehearsal arrangement brief">
    <h4 className="text-sm font-semibold">Arrangement practice brief</h4>
    <p className="text-xs text-muted-foreground">Preparation only. Practice rewards still use song-level familiarity; this brief does not change attendance, XP or the booked session.</p>
    <div className="flex flex-wrap gap-2">{ARRANGEMENT_VARIANTS.map(v=><Button key={v} type="button" size="sm" variant={variant===v?'default':'outline'} aria-pressed={variant===v} onClick={()=>{setVariant(v);setSource('suggested');}}>{labels[v]}</Button>)}</div>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant={source==='suggested'?'default':'outline'} onClick={()=>setSource('suggested')}>Roster defaults</Button>
      <Button type="button" size="sm" variant={source==='device'?'default':'outline'} disabled={!local} onClick={()=>setSource('device')}>Device draft</Button>
      <Button type="button" size="sm" variant={source==='shared'?'default':'outline'} disabled={!shared.data?.draft||shared.isError||shared.isFetching} onClick={()=>setSource('shared')}>Shared revision</Button>
    </div>
    <p className="text-xs text-muted-foreground">{!ownScope?'This song is outside the original band arrangement scope. Only roster suggestions are shown.':shared.isError?'Cloud arrangement unavailable; saved device drafts and roster defaults remain available.':shared.isFetching?'Checking shared arrangement…':null}</p>
    <Badge variant="outline">{selected.source==='shared'?'Shared revision '+selected.revision:selected.source==='device'?'Device draft':'Suggested lineup'}</Badge>
    {selected.source!==source&&<p className="text-xs text-destructive">Selected arrangement unavailable. Showing suggestions instead.</p>}
    {parts.map(part=><div key={part.id} className="rounded border p-2 text-sm">
      <span className="font-medium">{roster.find(m=>m.profile_id===part.performerId||'member:'+m.id===part.performerId)?.name??'Unavailable musician'}</span> · {part.role}
      {part.own&&<span className="text-xs text-muted-foreground"> (you)</span>}
      {!part.available&&<p className="text-xs text-destructive">Role needs review.</p>}
      {part.gear&&<p className="text-xs text-muted-foreground">Instrument preview: {part.gear.item?.name??'Provided equipment required'}{part.gear.preferenceUnavailable?' — saved choice unavailable':''}</p>}
    </div>)}
    {!parts.length&&<p className="text-xs text-muted-foreground">No {personalOnly?'personal ':''}parts selected for this arrangement.</p>}
    {!!brief.issues.length&&<p className="text-xs text-destructive">Review: {brief.issues.map(i=>i.replace(/_/g,' ')).join(', ')}</p>}
    <Button type="button" size="sm" variant="outline" onClick={()=>setShowGear(v=>!v)}>{showGear?'Hide':'Preview'} my instrument choices</Button>
    {showGear&&inventory.isError&&<p className="text-xs text-muted-foreground">Inventory unavailable. No instrument recommendation is confirmed.</p>}
    {!personalOnly&&<div className="space-y-1 text-xs"><p className="font-medium">Suggested practice agenda</p>{brief.agenda.map(a=><div key={a.label} className="flex justify-between gap-2"><span>{a.label}</span><span>{a.minutes} min</span></div>)}</div>}
  </section>;
}
export function RehearsalArrangementBrief({bandId,song,durationMinutes,personalOnly}:Props){
  const {profileId}=useActiveProfile();
  const query=useQuery({queryKey:['stagecraft-rehearsal-roster',profileId,bandId],enabled:!!profileId&&!!bandId,queryFn:async():Promise<NamedMember[]>=>{
    const client=supabase as any;
    const {data:permission,error:permissionError}=await client.rpc('get_band_operation_permissions',{p_band_id:bandId});
    if(permissionError||permission?.is_member!==true)throw Error('rehearsal_roster_unavailable');
    const {data,error}=await client.from('band_members').select('id,profile_id,instrument_role,instrument_roles,vocal_role,member_status,profiles:profiles!band_members_profile_id_fkey(display_name,username)').eq('band_id',bandId).eq('member_status','active');
    if(error)throw error;
    return (data??[]).map((m:any)=>({...m,name:m.profiles?.display_name||m.profiles?.username||'Band musician'}));
  },retry:false});
  if(!profileId)return null;
  if(query.isLoading)return <p className="text-xs text-muted-foreground">Loading rehearsal roles…</p>;
  if(!query.data||query.isError)return <p className="text-xs text-muted-foreground">Optional arrangement brief unavailable; normal rehearsal remains available.</p>;
  const scope={profileId,bandId,songId:song.id};
  return <Brief key={JSON.stringify([profileId,bandId,song.id])} scope={scope} songBandId={song.band_id} durationMinutes={durationMinutes} personalOnly={personalOnly} roster={query.data}/>;
}
