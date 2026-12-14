import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BellOff } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { listConversations } from "@/features/direct-messages/services/conversations";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { getActiveProfile } from "@/services/profileService";

export function ChatRecentConversations({profileId,onOpen}:{profileId:string;onOpen:(p:{profileId:string;displayName:string})=>void}){
 const {profileId:active,userId}=useActiveProfile();
 const client=useQueryClient();
 const [settingsId,setSettingsId]=useState<string|null>(null);
 const preferences=useMutation({mutationFn:async({id,action}:{id:string;action:string})=>{
 if(!userId || (await getActiveProfile(userId))?.id!==profileId)throw new Error("Character changed");
 const {data,error}=await (supabase as any).rpc("set_my_chat_conversation_preferences",{p_conversation_id:id,p_action:action});
 if(error||!data)throw new Error(error?.message||"Conversation unavailable");
 },onSuccess:()=>{setSettingsId(null);void client.invalidateQueries({queryKey:["mobile-conversations",profileId]});void client.invalidateQueries({queryKey:["dm-unread",profileId]});}});
 const [search,setSearch]=useState("");
 const [filter,setFilter]=useState<"all"|"unread"|"groups"|"archived">("all");
 const q=useQuery({queryKey:["mobile-conversations",profileId,active,"chat-recent",filter==="archived"],enabled:!!userId&&active===profileId,refetchInterval:30000,queryFn:async()=>{
   if(!userId || (await getActiveProfile(userId))?.id!==profileId)throw new Error("Character changed");
   const rows=await listConversations({limit:filter==="archived"?100:50,archived:filter==="archived",skipContextSync:true});
   if((await getActiveProfile(userId))?.id!==profileId)throw new Error("Character changed");
   return rows;
 }});
 const rows=active===profileId&&!q.isError?(q.data??[]):[];
 const visible=rows.filter(c=>(filter==="archived"?!!c.archived_at:!c.archived_at)&&c.other_profile_id&&(filter==="archived"||filter==="all"||filter==="unread"&&c.unread_count>0||filter==="groups"&&c.type==="group")&&[c.title,c.other_display_name,c.other_username,c.last_message_preview].some(v=>v?.toLowerCase().includes(search.trim().toLowerCase()))).sort((a,b)=>(Date.parse(b.last_message_at??"")||0)-(Date.parse(a.last_message_at??"")||0));
 return <section className="space-y-2 p-2" aria-label="Recent conversations">
 <h3 className="text-xs font-semibold">Recent conversations</h3>
 <input aria-label="Search recent conversations" placeholder="Search recent conversations" value={search} onChange={e=>setSearch(e.target.value)} maxLength={100} className="w-full rounded border bg-background p-2 text-sm"/>
 <div className="flex gap-1">{(["all","unread","groups","archived"] as const).map(f=><button key={f} type="button" aria-pressed={filter===f} onClick={()=>setFilter(f)} className={"rounded px-2 py-1 text-xs capitalize "+(filter===f?"bg-primary text-primary-foreground":"bg-muted")}>{f}</button>)}</div>
 {preferences.isError&&<p role="alert" className="text-xs text-destructive">Could not save conversation preferences. Try again.</p>}
 {q.isLoading?<p className="text-xs">Loading conversations…</p>:q.isError?<p className="text-xs">Conversations unavailable. <button type="button" onClick={()=>void q.refetch()}>Retry</button></p>:!visible.length?<p className="text-xs text-muted-foreground">No matching recent conversations.</p>:visible.map(c=>{
 const name=c.other_display_name||c.title||c.other_username||"Conversation";
 const muted=!!c.muted_until&&Date.parse(c.muted_until)>Date.now();
 return <div key={c.conversation_id} className="rounded border"><div className="flex items-center"><button type="button" onClick={()=>onOpen({profileId:c.other_profile_id!,displayName:name})} className="flex w-full items-center gap-2 rounded p-2 text-left hover:bg-muted">
 <Avatar className="h-9 w-9"><AvatarImage src={c.other_avatar_url??undefined}/><AvatarFallback>{name.slice(0,2).toUpperCase()}</AvatarFallback></Avatar>
 <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{name}{muted&&<BellOff className="ml-1 inline h-3 w-3" aria-label="Muted"/>}</span><span className="block truncate text-xs text-muted-foreground">{c.last_message_preview||"Start a conversation"}</span></span>
 <span className="shrink-0 text-right text-[10px] text-muted-foreground">{c.last_message_at&&new Date(c.last_message_at).toLocaleDateString()}{c.unread_count>0&&<span aria-label={c.unread_count+" unread messages"} className="block rounded-full bg-primary px-1 text-primary-foreground">{c.unread_count>99?"99+":c.unread_count}</span>}</span>
 </button><button type="button" className="shrink-0 px-2 py-3 text-sm" aria-label={"Settings for "+name} aria-expanded={settingsId===c.conversation_id} onClick={()=>{preferences.reset();setSettingsId(v=>v===c.conversation_id?null:c.conversation_id);}}>⋯</button></div>
 {settingsId===c.conversation_id&&<div className="flex flex-wrap gap-1 border-t p-2">{(c.archived_at?[["restore","Restore"]]:[["archive","Archive"]]).concat(muted?[["unmute","Unmute"]]:[["mute_1h","Mute 1 hour"],["mute_24h","Mute 24 hours"]]).map(([action,label])=><button key={action} type="button" disabled={preferences.isPending} className="rounded border px-2 py-1 text-xs" onClick={()=>preferences.mutate({id:c.conversation_id,action})}>{label}</button>)}</div>}</div>;
 })}
 </section>;
}
