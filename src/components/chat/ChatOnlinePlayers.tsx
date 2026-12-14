import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
type Player = { profile_id:string; display_name:string; avatar_url:string|null; is_friend:boolean };
export function useChatPresenceHeartbeat(profileId?:string|null) {
  useEffect(()=>{
    if(!profileId)return;
    const beat=()=>{if(document.visibilityState==="visible")void (supabase as any).rpc("chat_presence_heartbeat",{p_profile:profileId});};
    beat();
    const timer=window.setInterval(beat,45000);
    document.addEventListener("visibilitychange",beat);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",beat);};
  },[profileId]);
}
export function ChatOnlinePlayers({profileId,onMessage}:{profileId:string;onMessage:(player:{profileId:string;displayName:string})=>void}){
  const q=useQuery({queryKey:["chat-visible-presence",profileId],queryFn:async()=>{
    const {data,error}=await (supabase as any).rpc("chat_visible_presence",{p_viewer:profileId});
    if(error)throw error;
    return (data??[]) as Player[];
  },refetchInterval:30000,staleTime:0});
  const rows=q.isError?[]:q.data??[];
  return <div className="flex-1 min-h-0 overflow-y-auto p-2">
    <p className="mb-2 text-xs text-muted-foreground">Recently connected players who share their online status.</p>
    {q.isLoading?<p className="text-xs">Loading players…</p>:q.isError?<p className="text-xs">Presence unavailable. <button type="button" onClick={()=>void q.refetch()}>Retry</button></p>:!rows.length?<p className="text-xs">No visible online players.</p>:rows.map(p=><div key={p.profile_id} className="flex items-center gap-2 rounded p-2 hover:bg-muted">
      <Avatar className="h-8 w-8"><AvatarImage src={p.avatar_url??undefined}/><AvatarFallback>{p.display_name.slice(0,2).toUpperCase()}</AvatarFallback></Avatar>
      <Link className="min-w-0 flex-1 truncate text-sm hover:underline" to={`/player/${p.profile_id}`}>{p.display_name}<span className="block text-xs text-muted-foreground">Online{p.is_friend?" · Friend":""}</span></Link>
      {p.is_friend&&<button type="button" className="rounded border px-2 py-1 text-xs" onClick={()=>onMessage({profileId:p.profile_id,displayName:p.display_name})}>Message</button>}
    </div>)}
  </div>;
}
