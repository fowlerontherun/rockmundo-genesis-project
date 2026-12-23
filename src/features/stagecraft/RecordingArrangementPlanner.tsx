import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {supabase} from '@/integrations/supabase/client';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Card,CardContent,CardHeader,CardTitle} from '@/components/ui/card';
import {STAGE_INSTRUMENTS} from '../gig-demo-3d/instrumentCatalog';
import {getPerformerCapabilities,type RosterMember} from './rosterCapabilities';
import {draftStorageKey,toggleDraftRole,type ArrangementVariant} from './arrangementDraft';
import {loadSharedArrangement,type ArrangementRpc} from './arrangementPersistence';
import {recordingArrangementScope,recordingArrangementVariant,suggestedRecordingPlan,importRecordingPlan,reviewRecordingPlan,type RecordingPlan} from './recordingPlan';

type Props={profileId:string;bandId:string|null;song:{id:string;profile_id?:string|null;band_id?:string|null;title?:string};version?:'standard'|'remix'|'acoustic'};
type NamedMember=RosterMember&{name:string};
const rpc:ArrangementRpc=(name,args)=>(supabase as any).rpc(name,args);

function PlanEditor({props,roster,variant}:{props:Props;roster:NamedMember[];variant:ArrangementVariant}){
  const {profileId,bandId,song}=props;
  const scope=recordingArrangementScope(profileId,bandId,song);
  const [plan,setPlan]=useState<RecordingPlan>(()=>suggestedRecordingPlan(song.id,variant,roster));
  const [message,setMessage]=useState('');
  const [search,setSearch]=useState('');
  const [edited,setEdited]=useState(false);
  const shared=useQuery({queryKey:['stagecraft-recording-shared',profileId,bandId,song.id,variant],enabled:!!scope,queryFn:()=>loadSharedArrangement(rpc,scope!,variant),retry:false});
  const review=reviewRecordingPlan(plan,roster);
  const replace=(next:RecordingPlan)=>{setPlan(next);setEdited(false);setMessage('');};
  const useDevice=()=>{
    if(!scope)return;
    try{
      const next=importRecordingPlan(scope,variant,localStorage.getItem(draftStorageKey(scope,variant)),'device',null);
      if(next)replace(next);else setMessage('No valid saved device draft for this recording.');
    }catch{setMessage('Device draft could not be loaded.');}
  };
  const useShared=()=>{
    if(!scope||!shared.data?.draft)return;
    const next=importRecordingPlan(scope,variant,JSON.stringify(shared.data.draft),'shared',shared.data.revision);
    if(next)replace(next);else setMessage('Shared arrangement could not be loaded.');
  };
  return <Card>
    <CardHeader><CardTitle>Recording arrangement planner</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">Optional preparation only. These choices are not included in the current paid booking, attendance, recording credits or quality calculation. The existing booking still uses its normal lineup.</p>
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline">{variant==='acoustic'?'Acoustic / alternative':'Studio overdubs'}</Badge>
        <Badge variant="secondary">{plan.source==='shared'?'Shared revision '+plan.revision:plan.source==='device'?'Device draft':'Suggested plan'}{edited?' · edited':''}</Badge>
      </div>
      {scope?<div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={useDevice}>Load device draft</Button>
        <Button type="button" size="sm" variant="outline" disabled={!shared.data?.draft||shared.isFetching||shared.isError} onClick={useShared}>Load shared revision</Button>
        <Button type="button" size="sm" variant="outline" onClick={()=>replace(suggestedRecordingPlan(song.id,variant,roster))}>Reset</Button>
        {shared.isError&&<span className="text-xs text-muted-foreground">Cloud arrangement unavailable. Device drafts still work.</span>}
      </div>:<p className="text-xs text-muted-foreground">This song belongs to a different arrangement scope. Saved arrangements cannot be imported into this booking.</p>}
      <label className="block space-y-1 text-xs text-muted-foreground">Find instrument or vocal role
        <input type="search" className="block w-full rounded-md border bg-background p-2 text-sm" value={search} onChange={event=>setSearch(event.target.value)} />
      </label>
      {roster.map(member=>{
        const c=getPerformerCapabilities(member);
        if(!c)return null;
        return <div key={c.performerId} className="space-y-2 rounded-md border p-2">
          <p className="text-sm font-medium">{member.name}</p>
          <div className="flex flex-wrap gap-2">{c.options.filter(o=>o.role.toLowerCase().includes(search.trim().toLowerCase())).map(o=>{
            const selected=plan.draft.plan.parts.some(p=>p.performerId===c.performerId&&p.role===o.role&&p.kind===o.kind);
            return <Button key={o.role} type="button" size="sm" variant={selected?'default':'outline'} aria-pressed={selected} className="h-auto min-h-8 whitespace-normal" onClick={()=>{setPlan(old=>({...old,draft:toggleDraftRole(old.draft,roster,c.performerId,o.role)}));setEdited(true);setMessage('');}}>{o.role}</Button>;
          })}</div>
        </div>;
      })}
      <div className="rounded-md border p-2 text-sm space-y-1">
        <p className="font-medium">Planned parts ({plan.draft.plan.parts.length})</p>
        <p>{review.performers} musicians · {review.vocalParts} vocal parts</p>
        <p className="text-xs text-muted-foreground">Instruments: {review.instruments.join(', ')||'None selected'}</p>
        {plan.draft.plan.parts.map(part=><div key={part.id} className="flex flex-wrap items-center justify-between gap-1">
          <span>{roster.find(m=>getPerformerCapabilities(m)?.performerId===part.performerId)?.name??'Unavailable musician'} · {part.role}</span>
          <Button type="button" size="sm" variant="ghost" aria-label={'Remove '+part.role} onClick={()=>{setPlan(old=>({...old,draft:{...old.draft,plan:{...old.draft.plan,parts:old.draft.plan.parts.filter(p=>p.id!==part.id)}}}));setEdited(true);}}>Remove</Button>
        </div>)}
        {review.issues.length>0&&<p role="status" className="text-xs text-destructive">Draft needs review: {review.issues.map(i=>i.replace(/_/g,' ')).join(', ')}.</p>}
      </div>
      {scope&&<Button type="button" size="sm" variant="outline" disabled={review.issues.length>0} onClick={()=>{
        try{localStorage.setItem(draftStorageKey(scope,variant),JSON.stringify(plan.draft));setMessage('Device draft saved. Not attached to the recording booking.');}
        catch{setMessage('Device draft could not be saved.');}
      }}>Save device draft</Button>}
      {message&&<p role="status" className="text-xs text-muted-foreground">{message}</p>}
    </CardContent>
  </Card>;
}
export function RecordingArrangementPlanner(props:Props){
  const variant=recordingArrangementVariant(props.version);
  const query=useQuery({
    queryKey:['stagecraft-recording-roster',props.profileId,props.bandId],
    enabled:!!props.bandId,
    queryFn:async():Promise<NamedMember[]>=>{
      const client=supabase as any;
      const {data:permission,error:permissionError}=await client.rpc('get_band_operation_permissions',{p_band_id:props.bandId});
      if(permissionError)throw permissionError;
      if(permission?.can_manage_lineup!==true)throw Error('Band manager required');
      const {data,error}=await client.from('band_members').select('id,profile_id,instrument_role,instrument_roles,vocal_role,member_status,profiles:profiles!band_members_profile_id_fkey(display_name,username)').eq('band_id',props.bandId).eq('member_status','active');
      if(error)throw error;
      return (data??[]).map((m:any)=>({...m,name:m.profiles?.display_name||m.profiles?.username||'Band musician'}));
    },
  });
  if(props.bandId&&query.isLoading)return <p className="text-xs text-muted-foreground">Checking recording arrangement roster…</p>;
  if(props.bandId&&(query.isError||!query.data))return <p className="text-xs text-muted-foreground">Optional arrangement planner unavailable. Existing studio booking is unchanged.</p>;
  const roster:NamedMember[]=props.bandId?query.data!:[{id:props.profileId,profile_id:props.profileId,instrument_role:'None',instrument_roles:[...Object.values(STAGE_INSTRUMENTS).filter(i=>i.family!=='voice').map(i=>i.label),'Lead Vocals','Backing Vocals'],vocal_role:'None',member_status:'active',name:'Your character'}];
  return <PlanEditor key={JSON.stringify([props.profileId,props.bandId,props.song.id,variant])} props={props} roster={roster} variant={variant}/>;
}
