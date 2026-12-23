import {useState} from 'react';
import {SetlistEquipmentManifest} from './SetlistEquipmentManifest';
import {useQuery} from '@tanstack/react-query';
import {supabase} from '@/integrations/supabase/client';
import {useActiveProfile} from '@/hooks/useActiveProfile';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {getPerformerCapabilities,type RosterMember} from './rosterCapabilities';
import {draftStorageKey,parseStoredDraft,toggleDraftRole,draftIssues} from './arrangementDraft';
import {loadSharedArrangement,type ArrangementRpc} from './arrangementPersistence';
import {buildSetlistOverview,encodeOccurrence,readOccurrence,occurrenceStorageKey,songScope,suggestedOccurrence,type SetlistOccurrence,type SetlistScope,type OccurrenceDraft,type LiveVariant} from './setlistArrangementPlan';

type NamedMember=RosterMember&{name:string};
type Props={bandId:string;setlistId:string;items:readonly SetlistOccurrence[];originalSongIds:readonly string[]};
const rpc:ArrangementRpc=(name,args)=>(supabase as any).rpc(name,args);
function read(scope:SetlistScope,item:SetlistOccurrence){try{return readOccurrence(localStorage.getItem(occurrenceStorageKey(scope,item)),scope,item)??undefined;}catch{return undefined;}}
function Editor({scope,item,initial,roster,allowImport,onSaved}:{scope:SetlistScope;item:SetlistOccurrence;initial:OccurrenceDraft;roster:NamedMember[];allowImport:boolean;onSaved:()=>void}){
 const [choice,updateChoice]=useState(initial);
 const [message,setMessage]=useState('');
 const setChoice = (next: Parameters<typeof updateChoice>[0]) => {
   updateChoice(next);
   setMessage('Unsaved changes on this device.');
 };
 const variant=choice.draft.variant as LiveVariant;
 const shared=useQuery({queryKey:['stagecraft-setlist-shared',scope.profileId,scope.bandId,item.songId,variant],enabled:allowImport,queryFn:()=>loadSharedArrangement(rpc,songScope(scope,item),variant),retry:false});
 const issues=draftIssues(choice.draft,roster);
 const local=()=>{try{return allowImport?parseStoredDraft(localStorage.getItem(draftStorageKey(songScope(scope,item),variant)),songScope(scope,item),variant):null;}catch{return null;}};
 const device=local();
 const save=()=>{try{localStorage.setItem(occurrenceStorageKey(scope,item),encodeOccurrence(scope,item,choice,roster));setMessage('Saved on this device.');onSaved();}catch{setMessage('Could not save this arrangement. Review the parts and device storage.');}};
 return <div className="space-y-2 rounded border p-3">
   <p className="font-medium text-sm">{item.title} · {item.section==='encore'?'Encore':'Main'} {item.position}</p>
   <div className="flex flex-wrap gap-2">{(['live','acoustic'] as const).map(v=><Button key={v} type="button" size="sm" variant={variant===v?'default':'outline'} aria-pressed={variant===v} onClick={()=>{if(variant!==v)setChoice(suggestedOccurrence(item,roster,v));}}>{v==='live'?'Live':'Acoustic'}</Button>)}</div>
   <div className="flex flex-wrap gap-2">
     <Button type="button" variant="outline" size="sm" onClick={()=>setChoice(suggestedOccurrence(item,roster,variant))}>Roster defaults</Button>
     <Button type="button" variant="outline" size="sm" disabled={!device} onClick={()=>device&&setChoice({source:'device',draft:device,revision:null})}>Import device draft</Button>
     <Button type="button" variant="outline" size="sm" disabled={!allowImport||!shared.data?.draft||shared.isError||shared.isFetching} onClick={()=>shared.data?.draft&&setChoice({source:'shared',draft:shared.data.draft,revision:shared.data.revision})}>Import shared revision</Button>
   </div>
   <p className="text-xs text-muted-foreground">{!allowImport?'Original-band arrangement imports are unavailable for this song. You can still plan this occurrence.':shared.isError?'Shared arrangements unavailable. Device drafts remain usable.':''}</p>
   <Badge variant="outline">{choice.source==='shared'?'Shared revision '+choice.revision:choice.source==='custom'?'Custom occurrence':choice.source==='device'?'Device draft':'Suggested roles'}</Badge>
   {roster.map(member=>{const c=getPerformerCapabilities(member);if(!c)return null;return <div key={member.id} className="space-y-1">
    <p className="text-xs font-medium">{member.name}</p>
    <div className="flex flex-wrap gap-1">{c.options.map(option=>{const selected=choice.draft.plan.parts.some(p=>p.performerId===c.performerId&&p.role===option.role&&p.kind===option.kind);return <Button key={option.role} type="button" size="sm" className="h-auto min-h-8 whitespace-normal" variant={selected?'default':'outline'} aria-pressed={selected} onClick={()=>{setChoice(old=>({source:'custom',revision:null,draft:toggleDraftRole(old.draft,roster,c.performerId,option.role)}));}}>{option.role}</Button>;})}</div>
   </div>;})}
   {choice.draft.plan.parts.some(p=>!roster.some(m=>getPerformerCapabilities(m)?.performerId===p.performerId&&getPerformerCapabilities(m)?.options.some(o=>o.role===p.role&&o.kind===p.kind)))&&<div className="space-y-1"><p className="text-xs text-destructive">Unavailable parts</p>{choice.draft.plan.parts.filter(p=>!roster.some(m=>getPerformerCapabilities(m)?.performerId===p.performerId&&getPerformerCapabilities(m)?.options.some(o=>o.role===p.role&&o.kind===p.kind))).map(p=><Button key={p.id} type="button" size="sm" variant="outline" onClick={()=>setChoice(old=>({source:'custom',revision:null,draft:{...old.draft,plan:{...old.draft.plan,parts:old.draft.plan.parts.filter(x=>x.id!==p.id)}}}))}>Remove {p.role}</Button>)}</div>}
   {!!issues.length&&<p className="text-xs text-destructive">Review: {issues.map(i=>i.replace(/_/g,' ')).join(', ')}</p>}
   <Button type="button" size="sm" disabled={!!issues.length} onClick={save}>Save occurrence on this device</Button>
   {message&&<p role="status" className="text-xs text-muted-foreground">{message}</p>}
 </div>;
}
export function SetlistArrangementPlanner(props:Props){
 const {profileId}=useActiveProfile();
 const [expanded,setExpanded]=useState(false);
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [,setRefresh]=useState(0);
 const query=useQuery({queryKey:['stagecraft-setlist-roster',profileId,props.bandId],enabled:expanded&&!!profileId,queryFn:async():Promise<NamedMember[]>=>{
   const client=supabase as any;
   const {data:permission,error:permissionError}=await client.rpc('get_band_operation_permissions',{p_band_id:props.bandId});
   if(permissionError||permission?.is_member!==true||permission?.can_manage_lineup!==true)throw Error('setlist_arrangement_permission_required');
   const {data,error}=await client.from('band_members').select('id,profile_id,instrument_role,instrument_roles,vocal_role,member_status,profiles:profiles!band_members_profile_id_fkey(display_name,username)').eq('band_id',props.bandId).eq('member_status','active');
   if(error)throw error;
   return (data??[]).map((m:any)=>({...m,name:m.profiles?.display_name||m.profiles?.username||'Band musician'}));
 },retry:false});
 if(!profileId||!props.items.length)return null;
 const scope={profileId,bandId:props.bandId,setlistId:props.setlistId};
 const rows=expanded&&query.data&&!query.isError?buildSetlistOverview(props.items,query.data,Object.fromEntries(props.items.filter(i=>i.songId).map(i=>[i.id,read(scope,i)]))):[];
 const selected=rows.find(r=>r.item.id===selectedId&&r.choice);
 const name=(id:string)=>query.data?.find(m=>m.profile_id===id||'member:'+m.id===id)?.name??'Unavailable musician';
 return <section className="space-y-2 rounded-lg border p-3" aria-label="Setlist arrangement planner">
   <Button type="button" variant="outline" size="sm" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Hide':'Open'} song-by-song arrangement planner</Button>
   {expanded&&<>
    <p className="text-xs text-muted-foreground">Device-only preparation. Changing a role here does not change the booked gig, finalized lineup, physical gear or replay. Instrument types are not physical equipment reservations.</p>
    {query.isLoading?<p className="text-xs">Loading roster…</p>:query.isError?<p className="text-xs text-muted-foreground">Arrangement planning requires band lineup permission and a readable roster.</p>:<>
      <div className="space-y-2">{rows.map(({item,choice,issues,transitions})=><div key={item.id} className="rounded border p-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{item.section==='encore'?'Encore':'Main'} {item.position} · {item.title}</span>{choice&&<Button type="button" size="sm" variant="outline" onClick={()=>setSelectedId(id=>id===item.id?null:item.id)}>{selectedId===item.id?'Close':'Edit arrangement'}</Button>}</div>
        {choice?<><p className="text-xs text-muted-foreground">{choice.draft.variant} · {choice.source==='shared'?'shared revision '+choice.revision:choice.source} · {choice.draft.plan.parts.map(p=>name(p.performerId)+' — '+p.role).join('; ')||'No parts'}</p>
        {!!issues.length&&<p className="text-xs text-destructive">Needs review: {issues.join(', ')}</p>}
        {transitions.filter(t=>t.kind!=='equipment_unresolved').map(t=><p key={JSON.stringify([t.performerId,t.kind])} className="text-xs">{name(t.performerId)}: {t.from??'No part'} → {t.to??'No part'}</p>)}
        {transitions.some(t=>t.kind==='equipment_unresolved')&&<p className="text-xs text-muted-foreground">Physical instrument identity still needs resolution.</p>}</>:<p className="text-xs text-muted-foreground">Performance item / break; no instrument transition inferred.</p>}
        {item.section==='encore'&&<span className="sr-only">Encore section</span>}
      </div>)}</div>
      {!!rows.length&&<SetlistEquipmentManifest key={JSON.stringify([scope.profileId,scope.bandId,scope.setlistId])} scope={scope} rows={rows} originalSongIds={props.originalSongIds} name={name}/>}
      {selected?.choice&&query.data&&<Editor key={JSON.stringify([scope.profileId,scope.bandId,scope.setlistId,selected.item.id,selected.item.songId])} scope={scope} item={selected.item} initial={selected.choice} roster={query.data} allowImport={props.originalSongIds.includes(selected.item.songId??'')} onSaved={()=>setRefresh(n=>n+1)}/>}
    </>}
   </>}
 </section>;
}
