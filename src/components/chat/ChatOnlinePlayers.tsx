import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

type Player = { profile_id:string; display_name:string; avatar_url:string|null; is_friend:boolean };
type VisiblePlayer = Player & { activity?:string };

export function useChatPresenceHeartbeat(profileId?:string|null) {
  const {pathname}=useLocation();
  const activity = /^\/(?:mobile\/)?songwriting(?:\/|$)/.test(pathname) ? "Songwriting" : /^\/(?:mobile\/)?(?:recording|studio)(?:\/|$)/.test(pathname) ? "Recording" : /^\/(?:mobile\/)?rehearsal(?:\/|$)/.test(pathname) ? "Rehearsing" : /^\/(?:mobile\/)?(?:tour|tours)(?:\/|$)/.test(pathname) ? "Tour planning" : /^\/(?:mobile\/)?education(?:\/|$)/.test(pathname) ? "Learning" : null;
  useEffect(()=>{
    if(!profileId)return;
    let cancelled=false;
    let inFlight=false;
    const beat=async()=>{
      if(cancelled||inFlight||document.visibilityState!=="visible"||navigator.onLine===false)return;
      inFlight=true;
      try {
        const {error}=await (supabase as any).rpc("chat_presence_heartbeat",{p_profile:profileId});
        if(!error&&!cancelled&&document.visibilityState==="visible")await (supabase as any).rpc("chat_presence_activity",{p_profile:profileId,p_activity:activity});
      } catch { /* Heartbeat failure is nonfatal; next visible tick retries. */ }
      finally {inFlight=false;}
    };
    void beat();
    const timer=window.setInterval(beat,45000);
    document.addEventListener("visibilitychange",beat);
    window.addEventListener("online",beat);
    return ()=>{cancelled=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",beat);window.removeEventListener("online",beat);};
  },[profileId,activity]);
}

export function useVisibleChatPresence(profileId?:string|null,enabled=true) {
  const {userId,profileId:activeProfileId}=useActiveProfile();
  return useQuery({
    queryKey:["chat-visible-presence",profileId,userId],
    enabled:!!userId&&!!profileId&&profileId===activeProfileId&&enabled,
    queryFn:async():Promise<VisiblePlayer[]>=>{
      if(!profileId)return [];
      const {data,error}=await (supabase as any).rpc("chat_visible_presence",{p_viewer:profileId});
      if(error)throw error;
      const {data:statuses,error:activityError}=await (supabase as any).rpc("chat_visible_activity",{p_viewer:profileId});
      const activities=new Map<string,string>((activityError?[]:statuses??[]).map((s:{profile_id:string;activity:string})=>[s.profile_id,s.activity]));
      return ((data??[]) as Player[]).map(p=>({...p,activity:activities.get(p.profile_id)}));
    },
    refetchInterval:30000,refetchIntervalInBackground:false,staleTime:15000,refetchOnMount:"always",
  });
}

export function visiblePresenceSummary(rows:ReadonlyArray<Pick<Player,"is_friend">>) {
  const capped=rows.length>=100;
  const friendCount=rows.filter(p=>p.is_friend).length;
  return {online:rows.length,friends:friendCount,capped,label:capped?"100+":String(rows.length)};
}

export function ChatOnlinePlayers({profileId,onMessage}:{profileId:string;onMessage:(player:{profileId:string;displayName:string})=>void}){
  const q=useVisibleChatPresence(profileId);
  const [friendsOnly,setFriendsOnly]=useState(false);
  const [search,setSearch]=useState("");
  const rows=q.isError?[]:q.data??[];
  const summary=visiblePresenceSummary(rows);
  const filtered=rows.filter(p=>(!friendsOnly||p.is_friend)&&p.display_name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <div className="flex flex-1 min-h-0 flex-col">
    <div className="shrink-0 space-y-2 border-b p-2">
      <p className="text-xs text-muted-foreground">Recently connected players who share their online status.</p>
      {!q.isError&&!q.isLoading&&<p className="text-xs font-medium" role="status">{summary.label} visible online · {summary.capped?"At least ":""}{summary.friends} friends</p>}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Online player filter">
        <button type="button" aria-pressed={!friendsOnly} onClick={()=>setFriendsOnly(false)} className={cn("rounded border px-2 py-1.5 text-xs",!friendsOnly&&"bg-primary/10 text-primary")}>All players</button>
        <button type="button" aria-pressed={friendsOnly} onClick={()=>setFriendsOnly(true)} className={cn("rounded border px-2 py-1.5 text-xs",friendsOnly&&"bg-primary/10 text-primary")}>Friends</button>
      </div>
      <input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find online players…" aria-label="Find online players" className="w-full min-w-0 rounded border bg-background px-2 py-2 text-sm" />
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-2">
      {q.isLoading?<p className="text-xs">Loading players…</p>:q.isError?<p className="text-xs" role="alert">Presence unavailable. <button type="button" className="underline" onClick={()=>void q.refetch()}>Retry</button></p>:!filtered.length?<p className="text-xs text-muted-foreground">{rows.length?"No matching visible players.":"No visible online players."}</p>:filtered.map(p=><div key={p.profile_id} className="flex items-center gap-2 rounded p-2 hover:bg-muted">
        <span className="relative shrink-0"><Avatar className="h-8 w-8"><AvatarImage src={p.avatar_url??undefined}/><AvatarFallback>{p.display_name.slice(0,2).toUpperCase()}</AvatarFallback></Avatar><span aria-hidden="true" className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-background bg-emerald-500"/></span>
        <Link className="min-w-0 flex-1 truncate text-sm hover:underline" to={`/player/${p.profile_id}`}>{p.display_name}<span className="block text-xs text-muted-foreground">{p.activity ? `Viewing ${p.activity.toLowerCase()}` : "Recently online"}{p.is_friend?" · Friend":""}</span></Link>
        {p.is_friend&&<button type="button" className="rounded border px-2 py-1 text-xs" onClick={()=>onMessage({profileId:p.profile_id,displayName:p.display_name})}>Message</button>}
      </div>)}
    </div>
  </div>;
}
