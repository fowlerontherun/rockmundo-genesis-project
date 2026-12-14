import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Guitar } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const pattern=/(?:^|\s)\[recruitment:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\](?=\s|$)/gi;
export const recruitmentIdsInChat=(text:string)=>[...new Set(Array.from(text.matchAll(pattern),m=>m[1].toLowerCase()))].slice(0,2);
type Advert={id:string;band_id:string;instrument_role:string;vocal_role:string|null;description:string|null;expires_at:string;bands:{name:string;is_recruiting:boolean}|null};
const fields="id,band_id,instrument_role,vocal_role,description,expires_at,bands(name,is_recruiting)";
const db=supabase as any;
const active=()=>db.from("band_member_ads").select(fields).eq("status","active").gt("expires_at",new Date().toISOString());
export function useChatRecruitmentPreviews(messages:{message:string}[],profileId?:string|null){
 const ids=[...new Set(messages.flatMap(m=>recruitmentIdsInChat(m.message)))].sort();
 return useQuery({queryKey:["chat-recruitment",profileId,ids],enabled:!!profileId&&ids.length>0,refetchInterval:30000,queryFn:async()=>{
 const rows:Advert[]=[];
 for(let i=0;i<ids.length;i+=40){const {data,error}=await active().in("id",ids.slice(i,i+40));if(error)throw error;rows.push(...(data??[]));}
 return rows;
 }});
}
export function ChatRecruitmentCards({text,adverts}:{text:string;adverts:Advert[]}){
 return <>{recruitmentIdsInChat(text).map(id=>{
 const ad=adverts.find(a=>a.id===id&&Date.parse(a.expires_at)>Date.now()&&a.bands?.is_recruiting);
 if(!ad)return <p key={id} className="text-xs text-muted-foreground">Recruitment advert unavailable or closed.</p>;
 return <Link key={id} to="/social/recruitment" className="my-2 flex gap-3 rounded-lg border bg-muted/30 p-2 hover:bg-muted"><Guitar className="h-8 w-8 shrink-0 text-primary"/><div className="min-w-0"><p className="text-[10px] uppercase text-muted-foreground">Band recruitment</p><p className="font-semibold text-sm">{ad.bands?.name}</p><p className="text-xs">Wanted: {ad.instrument_role}{ad.vocal_role?" / "+ad.vocal_role:""}</p><p className="break-words text-xs">{ad.description}</p><p className="text-xs text-primary">Browse recruitment opportunities</p></div></Link>;
 })}</>;
}
export function ChatRecruitmentPicker({draft,onChange,profileId}:{draft:string;onChange:(v:string)=>void;profileId?:string|null}){
 const [open,setOpen]=useState(false);
 const q=useQuery({queryKey:["chat-recruitment-picker",profileId],enabled:open&&!!profileId,queryFn:async()=>{
 const {data,error}=await active().order("created_at",{ascending:false}).limit(40);if(error)throw error;return ((data??[]) as Advert[]).filter(a=>a.bands?.is_recruiting);
 }});
 return <div className="px-3 py-1"><button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Guitar className="h-4 w-4"/> Share recruitment advert</button>
 {open&&<div className="max-h-36 overflow-y-auto rounded border p-2">{q.isLoading?<p className="text-xs">Loading adverts…</p>:q.isError?<p className="text-xs">Adverts unavailable.</p>:!q.data?.length?<p className="text-xs">No active adverts.</p>:q.data.map(a=>{
 const next=(draft.trimEnd()+" [recruitment:"+a.id+"]").trimStart();
 return <button key={a.id} type="button" disabled={next.length>500} className="block w-full truncate rounded p-2 text-left text-xs hover:bg-muted disabled:opacity-50" onClick={()=>{onChange(next);setOpen(false);}}>{a.bands?.name} · {a.instrument_role}</button>;
 })}</div>}</div>;
}
