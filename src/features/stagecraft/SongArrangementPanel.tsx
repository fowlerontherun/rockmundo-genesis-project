import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useActiveProfile } from '@/hooks/useActiveProfile';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { STAGE_INSTRUMENTS } from '../gig-demo-3d/instrumentCatalog';
import { getPerformerCapabilities, type RosterMember } from './rosterCapabilities';
import { ARRANGEMENT_VARIANTS, defaultArrangement, draftIssues, draftStorageKey, parseStoredDraft, toggleDraftRole, type ArrangementDraft, type ArrangementVariant, type DraftScope } from './arrangementDraft';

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
  const draft = drafts[variant];
  const issues = draftIssues(draft,roster);
  const replace = (next: ArrangementDraft) => {
    setDrafts(old=>({...old,[variant]:next}));
    setDirty(old=>({...old,[variant]:true}));
    setMessage('');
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
        <h3 className="font-semibold">Song arrangement</h3><Badge variant="outline">Local draft</Badge>
      </div>
      <p className="text-sm text-muted-foreground">Choose who plays each instrument or vocal part. Drafts are stored on this device only; they are not shared with band members or used by recording and gig booking yet.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Arrangement variant">
        {ARRANGEMENT_VARIANTS.map(v=><Button key={v} size="sm" type="button" variant={variant===v?'default':'outline'} aria-pressed={variant===v} onClick={()=>{setVariant(v);setMessage('');}}>{labels[v]}{dirty[v]?' *':''}</Button>)}
      </div>
      <p className="text-xs text-muted-foreground">{variant==='studio'?'Select multiple instruments for separate studio overdubs.':'Choose one physical instrument and one compatible vocal part per musician.'}</p>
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
              return <Button key={option.role} type="button" size="sm" variant={selected?'default':'outline'} aria-pressed={selected} className="h-auto min-h-8 whitespace-normal" onClick={()=>replace(toggleDraftRole(draft,roster,capability.performerId,option.role))}>{option.role}</Button>;
            })}
            {!capability.options.length&&<p className="text-xs text-muted-foreground">No supported roles.</p>}
          </div>
        </div>;
      })}
      <div className="space-y-1">
        <p className="text-sm font-medium">Selected parts ({draft.plan.parts.length})</p>
        {draft.plan.parts.map(part=><div key={part.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{roster.find(m=>getPerformerCapabilities(m)?.performerId===part.performerId)?.name??'Former / unavailable musician'} · {part.role}</span>
          <Button size="sm" variant="ghost" type="button" aria-label={'Remove '+part.role} onClick={()=>replace({...draft,plan:{...draft.plan,parts:draft.plan.parts.filter(p=>p.id!==part.id)}})}>Remove</Button>
        </div>)}
      </div>
      {!!issues.length&&<div role="status" className="space-y-1 text-xs text-destructive">{[...new Set(issues)].map(issue=><p key={issue}>{issueLabels[issue]??'Review invalid performance parts: '+issue}</p>)}</div>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={!!issues.length} onClick={save}>Save on this device</Button>
        <Button type="button" size="sm" variant="outline" onClick={()=>replace(defaultArrangement(scope.songId,variant,roster))}>Reset to suggested draft</Button>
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
    queryFn:async():Promise<NamedMember[]|null>=>{
      const client=supabase as any;
      const {data:permission,error:permissionError}=await client.rpc('get_band_operation_permissions',{p_band_id:bandId});
      if(permissionError)throw permissionError;
      if(permission?.can_manage_lineup!==true)return null;
      const {data,error}=await client.from('band_members').select('id,profile_id,instrument_role,instrument_roles,vocal_role,member_status,profiles:profiles!band_members_profile_id_fkey(display_name,username)').eq('band_id',bandId).eq('member_status','active');
      if(error)throw error;
      return (data??[]).map((m:any)=>({id:m.id,profile_id:m.profile_id,instrument_role:m.instrument_role,instrument_roles:m.instrument_roles,vocal_role:m.vocal_role,member_status:m.member_status,name:m.profiles?.display_name||m.profiles?.username||'Band musician'}));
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
  const roster:NamedMember[]=bandId?query.data??[]:[{
    id:profileId,profile_id:profileId,member_status:'active',instrument_role:'None',
    instrument_roles:[...Object.values(STAGE_INSTRUMENTS).filter(i=>i.family!=='voice').map(i=>i.label),'Lead Vocals','Backing Vocals'],
    vocal_role:'None',name:profile?.display_name||profile?.username||'Solo artist',
  }];
  const scope={profileId,songId:song.id,bandId};
  return <DraftEditor key={draftStorageKey(scope,'studio')} scope={scope} roster={roster}/>;
}
