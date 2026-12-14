import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

interface Market {country:string;sales:number;streams:number;equivalent_units:number;earned_tier:string|null;next_tier:string|null;next_threshold:number|null}
const labels:Record<string,string>={silver:"Silver",gold:"Gold",platinum:"Platinum","2x_platinum":"2× Platinum","5x_platinum":"5× Platinum",diamond:"Diamond"};
const fmt=(n:number)=>Number(n).toLocaleString();
export function ReleaseCertificationProgress({releaseId}:{releaseId:string}){
 const {profileId,userId,isLoading}=useActiveProfile();
 const [expanded,setExpanded]=useState(false);
 const q=useQuery({
 queryKey:["release-certification-progress",userId,profileId,releaseId],
 enabled:!!userId&&!!profileId&&!!releaseId&&!isLoading,
 staleTime:60000,
 queryFn:async():Promise<Market[]>=>{
 const {data,error}=await (supabase as unknown as SupabaseClient).rpc("get_release_certification_progress",{p_release_id:releaseId});
 if(error)throw error;
 return (data??[]) as Market[];
 }});
 if(isLoading||q.isLoading)return <p role="status">Loading certification progress…</p>;
 if(!profileId||!userId)return <p>Select an active character to see certifications.</p>;
 if(q.isError)return <div role="alert"><p>Certification progress is unavailable. Only released music you have permission to manage is supported.</p><Button variant="outline" onClick={()=>void q.refetch()}>Retry</Button></div>;
 const markets=q.data??[];
 if(!markets.length)return <p className="text-muted-foreground">No eligible national activity recorded yet.</p>;
 return <section className="space-y-3"><p className="text-sm text-muted-foreground">Current recorded sales and settled regional streams contribute to certification. Awards are issued during the daily refresh.</p>{markets.slice(0,expanded?markets.length:10).map(m=>{
 const units=Number(m.equivalent_units), threshold=Number(m.next_threshold), remaining=Math.max(0,threshold-units), percentage=threshold>0?Math.min(100,Math.max(0,100*units/threshold)):0;
 return <article key={m.country} className="rounded-lg border p-3 space-y-2"><div className="flex justify-between gap-2"><strong>{m.country}</strong><span>{m.earned_tier?labels[m.earned_tier]??m.earned_tier:"Not certified"}</span></div><p className="text-xs text-muted-foreground">{fmt(m.sales)} sales · {fmt(m.streams)} streams · {fmt(units)} equivalent sales</p>{m.next_tier&&threshold>0?<><div className="flex justify-between text-sm"><span>Next: {labels[m.next_tier]??m.next_tier}</span><span>{percentage.toFixed(1)}%</span></div><Progress value={percentage} aria-label={m.country+" certification progress"}/><p className="text-xs text-muted-foreground">{remaining===0?"Threshold reached; awaiting daily award refresh":fmt(remaining)+" equivalent sales remaining"} · {fmt(threshold)} target</p></>:<p className="text-sm">Highest certification earned.</p>}</article>;
 })}{markets.length>10&&<Button variant="outline" onClick={()=>setExpanded(v=>!v)}>{expanded?"Show top 10":"Show all markets"}</Button>}</section>;
}
