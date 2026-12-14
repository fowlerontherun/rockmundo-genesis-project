import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const pattern = /(?:^|\s)\[achievement:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\](?=\s|$)/gi;
export function achievementIdsInChat(text: string) {
  return [...new Set(Array.from(text.matchAll(pattern), m => m[1].toLowerCase()))].slice(0,2);
}
type Earned = { id: string; profile_id: string; unlocked_at: string; achievement: { name: string; description: string | null; rarity: string | null } | null };
const fields = "id,profile_id,unlocked_at,achievement:achievements!player_achievements_achievement_id_fkey(name,description,rarity)";
const db = supabase as any;
export function useChatAchievementPreviews(messages: { message: string; profile_id: string | null }[], profileId?: string | null) {
  const ids = [...new Set(messages.flatMap(m => m.profile_id ? achievementIdsInChat(m.message) : []))].sort();
  return useQuery({
    queryKey: ["chat-achievement-previews", profileId, ids],
    enabled: !!profileId && ids.length > 0,
    staleTime: 60000,
    queryFn: async () => {
      const rows: Earned[] = [];
      for (let i=0;i<ids.length;i+=40) {
        const {data,error} = await db.from("player_achievements").select(fields).in("id",ids.slice(i,i+40)).not("unlocked_at","is",null);
        if(error) throw error;
        rows.push(...(data ?? []));
      }
      return rows;
    }
  });
}
export function ChatAchievementCards({text,senderProfileId,achievements}:{text:string;senderProfileId:string|null;achievements:Earned[]}) {
  if(!senderProfileId) return null;
  return <>{achievementIdsInChat(text).map(id => {
    const row=achievements.find(a=>a.id===id && a.profile_id===senderProfileId && a.unlocked_at);
    if(!row?.achievement) return null;
    return <Link key={id} to={`/player/${senderProfileId}`} className="my-2 flex items-center gap-3 rounded-lg border bg-muted/30 p-2 hover:bg-muted">
      <Trophy className="h-8 w-8 shrink-0 text-amber-500"/>
      <div className="min-w-0"><p className="text-[10px] uppercase text-muted-foreground">Achievement unlocked · {row.achievement.rarity ?? "Achievement"}</p>
      <p className="text-sm font-semibold">{row.achievement.name}</p><p className="text-xs">{row.achievement.description}</p>
      <time className="text-xs text-muted-foreground" dateTime={row.unlocked_at}>{new Date(row.unlocked_at).toLocaleDateString()}</time><p className="text-xs text-primary">View player profile</p></div>
    </Link>;
  })}</>;
}
export function ChatAchievementPicker({draft,onChange,profileId}:{draft:string;onChange:(v:string)=>void;profileId?:string|null}) {
  const [open,setOpen]=useState(false);
  const query=useQuery({
    queryKey:["chat-earned-achievements",profileId],enabled:open && !!profileId,
    queryFn:async()=>{
      const {data,error}=await db.from("player_achievements").select(fields).eq("profile_id",profileId).not("unlocked_at","is",null).order("unlocked_at",{ascending:false}).limit(30);
      if(error) throw error;
      return (data??[]) as Earned[];
    }
  });
  return <div className="px-3 py-1"><button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Trophy className="h-4 w-4"/> Share achievement</button>
  {open && <div className="mt-1 max-h-36 overflow-y-auto rounded border p-2">
    {query.isLoading?<p className="text-xs">Loading achievements…</p>:query.isError?<p className="text-xs">Achievements unavailable.</p>:!query.data?.length?<p className="text-xs">No unlocked achievements yet.</p>:query.data.map(a=>{
      const next=(draft.trimEnd()+" [achievement:"+a.id+"]").trimStart();
      return <button type="button" key={a.id} disabled={next.length>500 || !a.achievement} className="block w-full truncate rounded p-2 text-left text-xs hover:bg-muted disabled:opacity-50" onClick={()=>{onChange(next);setOpen(false);}}>{a.achievement?.name ?? "Achievement"} · {a.achievement?.rarity ?? ""}</button>;
    })}
  </div>}</div>;
}
