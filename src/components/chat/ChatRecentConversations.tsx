import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { listConversations } from "@/features/direct-messages/services/conversations";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { getActiveProfile } from "@/services/profileService";

export function ChatRecentConversations({profileId,onOpen}:{profileId:string;onOpen:(p:{profileId:string;displayName:string})=>void}){
 const {profileId:active,userId}=useActiveProfile();
 const [search,setSearch]=useState("");
 const [filter,setFilter]=useState<"all"|"unread"|"groups">("all");
 const q=useQuery({queryKey:["mobile-conversations",profileId,active,"chat-recent"],enabled:!!userId&&active===profileId,refetchInterval:30000,queryFn:async()=>{
   if(!userId || (await getActiveProfile(userId))?.id!==profileId)throw new Error("Character changed");
   const rows=await listConversations({limit:50,skipContextSync:true});
   if((await getActiveProfile(userId))?.id!==profileId)throw new Error("Character changed");
   return rows;
 }});
 const rows=active===profileId&&!q.isError?(q.data??[]):[];
 const visible=rows.filter(c=>!c.archived_at&&c.other_profile_id&&(filter==="all"||filter==="unread"&&c.unread_count>0||filter==="groups"&&c.type==="group")&&[c.title,c.other_display_name,c.other_username,c.last_message_preview].some(v=>v?.toLowerCase().includes(search.trim().toLowerCase()))).sort((a,b)=>(Date.parse(b.last_message_at??"")||0)-(Date.parse(a.last_message_at??"")||0));
 return <section className="space-y-2 p-2" aria-label="Recent conversations">
 <h3 className="text-xs font-semibold">Recent conversations</h3>
 <input aria-label="Search recent conversations" placeholder="Search recent conversations" value={search} onChange={e=>setSearch(e.target.value)} maxLength={100} className="w-full rounded border bg-background p-2 text-sm"/>
 <div className="flex gap-1">{(["all","unread","groups"] as const).map(f=><button key={f} type="button" aria-pressed={filter===f} onClick={()=>setFilter(f)} className={"rounded px-2 py-1 text-xs capitalize "+(filter===f?"bg-primary text-primary-foreground":"bg-muted")}>{f}</button>)}</div>
 {q.isLoading?<p className="text-xs">Loading conversations…</p>:q.isError?<p className="text-xs">Conversations unavailable. <button type="button" onClick={()=>void q.refetch()}>Retry</button></p>:!visible.length?<p className="text-xs text-muted-foreground">No matching recent conversations.</p>:visible.map(c=>{
 const name=c.other_display_name||c.title||c.other_username||"Conversation";
 return <button key={c.conversation_id} type="button" onClick={()=>onOpen({profileId:c.other_profile_id!,displayName:name})} className="flex w-full items-center gap-2 rounded p-2 text-left hover:bg-muted">
 <Avatar className="h-9 w-9"><AvatarImage src={c.other_avatar_url??undefined}/><AvatarFallback>{name.slice(0,2).toUpperCase()}</AvatarFallback></Avatar>
 <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{name}</span><span className="block truncate text-xs text-muted-foreground">{c.last_message_preview||"Start a conversation"}</span></span>
 <span className="shrink-0 text-right text-[10px] text-muted-foreground">{c.last_message_at&&new Date(c.last_message_at).toLocaleDateString()}{c.unread_count>0&&<span aria-label={c.unread_count+" unread messages"} className="block rounded-full bg-primary px-1 text-primary-foreground">{c.unread_count>99?"99+":c.unread_count}</span>}</span>
 </button>;
 })}
 </section>;
}
