import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PersonalSongInstrumentPanel } from './PersonalSongInstrumentPanel';
import { STAGE_INSTRUMENTS } from '../gig-demo-3d/instrumentCatalog';
import { getPerformerCapabilities, type RosterMember } from './rosterCapabilities';
import { ARRANGEMENT_VARIANTS, defaultArrangement, draftIssues, draftStorageKey, parseStoredDraft, toggleDraftRole, type ArrangementDraft, type ArrangementVariant, type DraftScope } from './arrangementDraft';

import { ArrangementPersistenceError, loadSharedArrangement, saveSharedArrangement, type ArrangementRpc, type SharedArrangement } from './arrangementPersistence';

const arrangementRpc: ArrangementRpc = (name,args) => (supabase as any).rpc(name,args);
const sharedKey = (scope: DraftScope, variant: ArrangementVariant) => ['stagecraft-shared',scope.profileId,scope.songId,scope.bandId,variant] as const;
function errorMessage(error: unknown) {
  if(error instanceof ArrangementPersistenceError) {
    if(error.kind==='conflict') return 'Another save has created a newer revision. Your draft is unchanged. Check the latest shared arrangement before saving again.';
    if(error.kind==='not_deployed') return 'Cloud arrangements are not available yet. You can still save on this device.';
    if(error.kind==='forbidden') return 'You no longer have permission to access this arrangement.';
  }
  return 'Cloud arrangement request failed. Your local draft is unchanged.';
}

type NamedMember = RosterMember & { name: string };
type SongScope = { id: string; profile_id: string | null; band_id: string | null; archived?: boolean | null };
const labels: Record<ArrangementVariant,string> = { studio: 'Studio', live: 'Live', acoustic: 'Acoustic / alternative' };
const issueLabels: Record<string,string> = {
  empty_arrangement: 'Select at least one performance part.',
  performer_not_in_roster: 'A performer is no longer in the active roster.',
  role_not_available: 'A selected role is no longer available.',
  incompatible_live_vocals: 'This wind/brass part cannot be played whilst singing continuously.',
  multiple_live_instruments: 'A live performer can play only one physical instrument at a time.',
  multiple_live_vocals: 'A live performer can have only one vocal part.',
};

function DraftEditor({ scope, roster }: { scope: DraftScope; roster: NamedMember[] }) {
  const [variant,setVariant] = useState<ArrangementVariant>('studio');
  const [drafts,setDrafts] = useState<Record<ArrangementVariant,ArrangementDraft>>(() => {
    const read = (v: ArrangementVariant) => {
      try { return parseStoredDraft(localStorage.getItem(draftStorageKey(scope,v)),scope,v) ?? defaultArrangement(scope.songId,v,roster); }
      catch { return defaultArrangement(scope.songId,v,roster); }
    };
    return {studio:read('studio'),live:read('live'),acoustic:read('acoustic')};
  });
  const [message,setMessage] = useState('');
  const [roleSearch,setRoleSearch] = useState('');
  const [dirty,setDirty] = useState<Partial<Record<ArrangementVariant,boolean>>>({});
  const queryClient = useQueryClient();
  const [base,setBase] = useState<Partial<Record<ArrangementVariant,number>>>({});
  const [busy,setBusy] = useState(false);
  const inFlight = useRef(false);
  const shared = useQuery({
    queryKey:sharedKey(scope,variant),
    queryFn:()=>loadSharedArrangement(arrangementRpc,scope,variant),
    retry:false,
  });
  const draft = drafts[variant];
  const issues = draftIssues(draft,roster);
  const replace = (next: ArrangementDraft) => {
    setDrafts(old=>({...old,[variant]:next}));
    setDirty(old=>({...old,[variant]:true}));
    setMessage('');
  };
  const adoptShared = (value: SharedArrangement) => {
    if(value.draft) {
      setDrafts(old=>({...old,[variant]:value.draft!}));
      setDirty(old=>({...old,[variant]:true}));
    }
    setBase(old=>({...old,[variant]:value.revision}));
    setMessage(value.draft?'Shared revision '+value.revision+' loaded into your draft.':'No shared revision exists. Your draft can be saved as revision 1.');
  };
  const saveCloud = async () => {
    if(inFlight.current || issues.length || base[variant]===undefined || shared.isError || shared.data?.revision!==base[variant])return;
    inFlight.current=true;
    setBusy(true);
    try {
      const result=await saveSharedArrangement(arrangementRpc,scope,draft,base[variant]!);
      queryClient.setQueryData(sharedKey(scope,variant),result);
      setBase(old=>({...old,[variant]:result.revision}));
      setMessage('Shared revision '+result.revision+' saved.');
    } catch(error) {
      setMessage(errorMessage(error));
      // Do not automatically adopt a newer revision or retry a write.
      void shared.refetch();
    } finally {
      inFlight.current=false;
      setBusy(false);
    }
  };
  const save = () => {
    if(issues.length) return;
    try {
      localStorage.setItem(draftStorageKey(scope,variant),JSON.stringify(draft));
      setDirty(old=>({...old,[variant]:false}));
      setMessage(labels[variant]+' draft saved on this device.');
    } catch { setMessage('Could not save this draft on this device. Your unsaved changes are still open.'); }
  };
  return (
    <section aria-label="Song arrangement" className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Song arrangement</h3><Badge variant="outline">{base[variant]===undefined?"Local draft":"Based on revision "+base[variant]}</Badge>
      </div>
      <p className="text-sm text-muted-foreground">Choose who plays each instrument or vocal part. Save on this device or explicitly publish a shared revision when cloud storage is available. Neither draft nor shared revisions affect recording or gigs yet.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Arrangement variant">
        {ARRANGEMENT_VARIANTS.map(v=><Button key={v} size="sm" type="button" variant={variant===v?'default':'outline'} disabled={busy} aria-pressed={variant===v} onClick={()=>{setVariant(v);setMessage('');}}>{labels[v]}{dirty[v]?' *':''}</Button>)}
      </div>
      <p className="text-xs text-muted-foreground">{variant==='studio'?'Select multiple instruments for separate studio overdubs.':'Choose one physical instrument and one compatible vocal part per musician.'}</p>
      <div className="space-y-2 rounded-md border p-2 text-sm">
        {shared.isLoading ? <p>Checking shared arrangement…</p> : shared.isError ? <p role="status">{errorMessage(shared.error)}</p> : shared.data ? <>
          <p>{shared.data.revision ? 'Latest shared revision: '+shared.data.revision : 'No shared arrangement yet.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" type="button" disabled={busy||shared.isFetching} onClick={()=>void shared.refetch()}>Check latest</Button>
            <Button size="sm" variant="outline" type="button" disabled={busy||shared.isFetching} onClick={()=>adoptShared(shared.data!)}>{shared.data.draft?'Replace editor with shared revision':'Use current draft for first shared revision'}</Button>
            <Button size="sm" type="button" disabled={busy||shared.isFetching||!!issues.length||base[variant]!==shared.data.revision} onClick={()=>void saveCloud()}>{busy?'Saving…':'Save shared revision'}</Button>
          </div>
          {base[variant]!==undefined&&base[variant]!==shared.data.revision&&<p className="text-xs text-destructive">The shared arrangement has changed. Save a device copy before replacing your editor.</p>}
        </>:null}
      </div>
      <label className="block space-y-1 text-xs text-muted-foreground">
        Find an instrument or vocal role
        <input type="search" className="block w-full rounded-md border bg-background p-2 text-sm" value={roleSearch} onChange={event=>setRoleSearch(event.target.value)} placeholder="e.g. keyboard or guitar" />
      </label>
      {roster.map(member=>{
        const capability=getPerformerCapabilities(member);
        if(!capability)return null;
        return <div key={capability.performerId} className="space-y-2 rounded-md border p-2">
          <p className="font-medium text-sm">{member.name}</p>
          <div className="flex flex-wrap gap-2">
            {capability.options.filter(option=>option.role.toLowerCase().includes(roleSearch.trim().toLowerCase())).map(option=>{
              const selected=draft.plan.parts.some(p=>p.performerId===capability.performerId&&p.role===option.role&&p.kind===option.kind);
              return <Button key={option.role} type="button" size="sm" variant={selected?'default':'outline'} disabled={busy} aria-pressed={selected} className="h-auto min-h-8 whitespace-normal" onClick={()=>replace(toggleDraftRole(draft,roster,capability.performerId,option.role))}>{option.role}</Button>;
            })}
            {!capability.options.length&&<p className="text-xs text-muted-foreground">No supported roles.</p>}
          </div>
        </div>;
      })}
      <div className="space-y-1">
        <p className="text-sm font-medium">Selected parts ({draft.plan.parts.length})</p>
        {draft.plan.parts.map(part=><div key={part.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{roster.find(m=>getPerformerCapabilities(m)?.performerId===part.performerId)?.name??'Former / unavailable musician'} · {part.role}</span>
          <Button size="sm" variant="ghost" type="button" disabled={busy} aria-label={'Remove '+part.role} onClick={()=>replace({...draft,plan:{...draft.plan,parts:draft.plan.parts.filter(p=>p.id!==part.id)}})}>Remove</Button>
        </div>)}
      </div>
      {!!issues.length&&<div role="status" className="space-y-1 text-xs text-destructive">{[...new Set(issues)].map(issue=><p key={issue}>{issueLabels[issue]??'Review invalid performance parts: '+issue}</p>)}</div>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy||!!issues.length} onClick={save}>Save on this device</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>replace(defaultArrangement(scope.songId,variant,roster))}>Reset to suggested draft</Button>
        {variant==='acoustic'&&<Button type="button" size="sm" variant="outline" onClick={()=>replace({...draft,plan:{...drafts.live.plan,parts:[...drafts.live.plan.parts]}})}>Copy live draft</Button>}
      </div>
      {message&&<p role="status" className="text-xs text-muted-foreground">{message}</p>}
    </section>
  );
}

export function SongArrangementPanel({ song }: { song: SongScope }) {
  const {profileId,profile}=useActiveProfile();
  const bandId=song.band_id;
  const query=useQuery({
    queryKey:['stagecraft-arrangement-roster',profileId,bandId],
    enabled:!!profileId&&!!bandId&&!song.archived,
    queryFn:async():Promise<{roster:NamedMember[];canEdit:boolean}|null>=>{
      const client=supabase as any;
      const {data:permission,error:permissionError}=await client.rpc('get_band_operation_permissions',{p_band_id:bandId});
      if(permissionError)throw permissionError;
      if(permission?.is_member!==true)return null;
      const {data,error}=await client.from('band_members').select('id,profile_id,instrument_role,instrument_roles,vocal_role,member_status,profiles:profiles!band_members_profile_id_fkey(display_name,username)').eq('band_id',bandId).eq('member_status','active');
      if(error)throw error;
      return {canEdit:permission?.can_manage_lineup===true,roster:(data??[]).map((m:any)=>({id:m.id,profile_id:m.profile_id,instrument_role:m.instrument_role,instrument_roles:m.instrument_roles,vocal_role:m.vocal_role,member_status:m.member_status,name:m.profiles?.display_name||m.profiles?.username||'Band musician'}))};
    },
  });
  if(!profileId||song.archived)return null;
  if(bandId){
    if(query.isLoading)return <p className="text-xs text-muted-foreground">Checking arrangement permissions…</p>;
    if(query.isError)return <p className="text-xs text-muted-foreground">Arrangement roster unavailable. <Button size="sm" variant="ghost" onClick={()=>void query.refetch()}>Retry</Button></p>;
    if(!query.data)return null;
  }else if(song.profile_id!==profileId)return null;
  // Solo owners may draft parts from the catalogue; this does not prove skill,
  // ownership or studio eligibility. None prevents inventing a default part.
  const roster:NamedMember[]=bandId?query.data?.roster??[]:[{
    id:profileId,profile_id:profileId,member_status:'active',instrument_role:'None',
    instrument_roles:[...Object.values(STAGE_INSTRUMENTS).filter(i=>i.family!=='voice').map(i=>i.label),'Lead Vocals','Backing Vocals'],
    vocal_role:'None',name:profile?.display_name||profile?.username||'Solo artist',
  }];
  const scope={profileId,songId:song.id,bandId};
  const ownMember=roster.find(member=>member.profile_id===profileId);
  const roles=ownMember?getPerformerCapabilities(ownMember)?.options.filter(option=>option.kind==='instrument').map(option=>option.role)??[]:[];
  return <div className="space-y-3">
    {bandId&&!query.data?.canEdit?<SharedArrangementViewer key={draftStorageKey(scope,'studio')} scope={scope} roster={roster}/>:<DraftEditor key={draftStorageKey(scope,'studio')} scope={scope} roster={roster}/>}
    {ownMember&&<PersonalSongInstrumentPanel key={draftStorageKey(scope,'live')} scope={scope} roles={roles}/>}
  </div>;
}

function SharedArrangementViewer({scope,roster}:{scope:DraftScope;roster:NamedMember[]}) {
  const [variant,setVariant]=useState<ArrangementVariant>('studio');
  const query=useQuery({queryKey:sharedKey(scope,variant),queryFn:()=>loadSharedArrangement(arrangementRpc,scope,variant),retry:false});
  return <section aria-label="Shared song arrangement" className="space-y-2 rounded-lg border p-3">
    <h3 className="font-semibold">Shared arrangement</h3>
    <p className="text-xs text-muted-foreground">Band managers can publish revisions. These plans do not confirm recording or gig attendance.</p>
    <div className="flex flex-wrap gap-2">{ARRANGEMENT_VARIANTS.map(v=><Button key={v} size="sm" type="button" variant={v===variant?'default':'outline'} aria-pressed={v===variant} onClick={()=>setVariant(v)}>{labels[v]}</Button>)}</div>
    {query.isLoading?<p>Loading shared arrangement…</p>:query.isError?<p role="status">{errorMessage(query.error)}</p>:query.data?.draft?<div className="space-y-1">
      <Badge variant="outline">Revision {query.data.revision}</Badge>
      {query.data.draft.plan.parts.map(part=><p key={part.id} className="text-sm">{roster.find(member=>getPerformerCapabilities(member)?.performerId===part.performerId)?.name??'Former / unavailable musician'} · {part.role}</p>)}
    </div>:<p className="text-sm text-muted-foreground">No shared arrangement yet.</p>}
    <Button size="sm" type="button" variant="outline" disabled={query.isFetching} onClick={()=>void query.refetch()}>Refresh</Button>
  </section>;
}
