import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trophy } from "lucide-react";

const tiers = ["silver","gold","platinum","2x_platinum","5x_platinum","diamond"] as const;
type Tier = typeof tiers[number];
const labels: Record<Tier,string> = {silver:"Silver",gold:"Gold",platinum:"Platinum","2x_platinum":"2× Platinum","5x_platinum":"5× Platinum",diamond:"Diamond"};
const colors: Record<Tier,string> = {silver:"bg-slate-300",gold:"bg-amber-400",platinum:"bg-zinc-400","2x_platinum":"bg-zinc-400","5x_platinum":"bg-zinc-400",diamond:"bg-sky-300"};
interface Award {release_id:string; country:string; tier:Tier; threshold:number; equivalent_units:number; awarded_at:string; releases:{title:string;band_id:string}}
export function NationalTrophyCabinet({bandId}:{bandId:string}) {
  const {profileId,userId,isLoading:profileLoading}=useActiveProfile();
  const [expanded,setExpanded]=useState(false);
  const query=useQuery({
    queryKey:["national-trophy-cabinet",userId,profileId,bandId],
    enabled:!!userId&&!!profileId&&!!bandId&&!profileLoading,
    staleTime:60000,
    queryFn:async ():Promise<Award[]>=>{
      const rows:Award[]=[];
      for(let offset=0;;offset+=500){
        const {data,error}=await (supabase as any).from("national_record_certifications")
          .select("release_id,country,tier,threshold,equivalent_units,awarded_at,releases!inner(title,band_id)")
          .eq("releases.band_id",bandId).order("release_id").order("country").order("tier").range(offset,offset+499);
        if(error) throw error;
        rows.push(...(data??[]));
        if(!data||data.length<500)break;
      }
      return rows;
    }
  });
  const best=new Map<string,Award>();
  for(const a of query.data??[]){
    if(!tiers.includes(a.tier))continue;
    const key=a.release_id+":"+a.country;
    const previous=best.get(key);
    if(!previous||tiers.indexOf(a.tier)>tiers.indexOf(previous.tier))best.set(key,a);
  }
  const awards=[...best.values()].sort((a,b)=>tiers.indexOf(b.tier)-tiers.indexOf(a.tier)||a.releases.title.localeCompare(b.releases.title)||a.country.localeCompare(b.country));
  return <Card>
    <CardHeader><CardTitle className="flex items-center gap-2"><Trophy className="h-5 w-5"/> National Record Certifications</CardTitle><CardDescription>Highest earned certification for each release and country. Figures show equivalent sales at the time of the award, not current sales.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {profileLoading||query.isLoading?<p role="status">Loading certifications…</p>:!userId||!profileId?<p>Select an active character.</p>:query.isError?<div role="alert"><p>Unable to load certifications.</p><Button variant="outline" onClick={()=>void query.refetch()}>Retry</Button></div>:!awards.length?<p className="text-muted-foreground">No national certifications earned yet.</p>:<>
        <div className="flex flex-wrap gap-3 text-sm">{[...tiers].reverse().map(t=>{const count=awards.filter(a=>a.tier===t).length;return count>0?<span key={t} className="rounded-md border px-3 py-2">{labels[t]}: <strong>{count}</strong></span>:null;})}</div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{awards.slice(0,expanded?awards.length:12).map(a=><div key={a.release_id+":"+a.country} className="flex items-center gap-3 rounded-lg border p-3"><div aria-hidden="true" className={"relative h-12 w-12 shrink-0 rounded-full border-4 border-neutral-500 "+colors[a.tier]}><div className="absolute inset-3 rounded-full border-2 border-neutral-700"/><div className="absolute inset-[19px] rounded-full bg-neutral-800"/></div><div className="min-w-0"><p className="font-semibold break-words">{a.releases.title}</p><p className="text-sm">{a.country} · {labels[a.tier]}</p><p className="text-xs text-muted-foreground">{Number(a.equivalent_units).toLocaleString()} equivalent sales at award</p></div></div>)}</div>
        {awards.length>12&&<Button variant="outline" onClick={()=>setExpanded(v=>!v)}>{expanded?"Show fewer":`Show all ${awards.length} certifications`}</Button>}
      </>}
    </CardContent>
  </Card>;
}
