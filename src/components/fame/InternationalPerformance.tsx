import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Globe } from "lucide-react";

interface Market {
  country: string; fans: number; fame: number; sales: number; previous_sales: number;
  streams: number; previous_streams: number; best_rank: number | null; has_performed: boolean;
}
type Sort = "sales" | "streams" | "fans" | "growth" | "rank";
const fmt = (n: number) => Number(n).toLocaleString();
export const salesGrowth = (m: Market) => m.previous_sales > 0 ? (m.sales-m.previous_sales)/m.previous_sales*100 : null;
export function InternationalPerformance({ bandId }: { bandId: string }) {
  const { profileId, userId, isLoading: profileLoading } = useActiveProfile();
  const [sort,setSort] = useState<Sort>("sales");
  const [expanded,setExpanded] = useState(false);
  const query = useQuery({
    queryKey:["band-international-performance",userId,profileId,bandId],
    queryFn:async ():Promise<Market[]> => {
      const {data,error} = await (supabase as any).rpc("band_international_performance",{p_band_id:bandId});
      if(error) throw error;
      return (data ?? []).map((row: Market) => ({...row, fans:Number(row.fans), fame:Number(row.fame), sales:Number(row.sales), previous_sales:Number(row.previous_sales), streams:Number(row.streams), previous_streams:Number(row.previous_streams)}));
    },
    enabled:!!bandId && !!profileId && !!userId && !profileLoading,
    staleTime:60000,
  });
  const markets = query.data ?? [];
  const sorted = [...markets].sort((a,b) => {
    if(sort==="rank") return (a.best_rank??Infinity)-(b.best_rank??Infinity)||a.country.localeCompare(b.country);
    if(sort==="growth") return (salesGrowth(b)??-Infinity)-(salesGrowth(a)??-Infinity)||b.sales-a.sales;
    return b[sort]-a[sort]||a.country.localeCompare(b.country);
  });
  const tour = [...markets].filter(m=>m.fans>0&&!m.has_performed).sort((a,b)=>b.fans-a.fans)[0];
  const promo = [...markets].filter(m=>m.previous_sales>0 && m.sales>m.previous_sales).sort((a,b)=>(b.sales-b.previous_sales)-(a.sales-a.previous_sales))[0];
  return <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2"><Globe className="h-5 w-5"/> International Performance</CardTitle>
      <CardDescription>Recorded country sales and streams: today and the previous six UTC days, compared with the preceding seven days. Fans are current totals. Streaming excludes unallocated worldwide activity.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      {profileLoading || query.isLoading ? <p role="status">Loading international performance…</p> : !profileId || !userId ? <p>Select an active character to view band performance.</p> : query.isError ? <div role="alert"><p>International performance is unavailable. Check your active band membership and try again.</p><Button variant="outline" onClick={()=>void query.refetch()}>Retry</Button></div> : markets.length===0 ? <p className="text-muted-foreground">No recorded regional activity yet. Release music and build your audience.</p> : <>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg bg-muted p-3"><div className="text-sm text-muted-foreground">Markets with activity or fans</div><strong>{markets.length}</strong></div>
          <div className="rounded-lg bg-muted p-3"><div className="text-sm text-muted-foreground">Regional sales</div><strong>{fmt(markets.reduce((n,m)=>n+m.sales,0))}</strong></div>
          <div className="rounded-lg bg-muted p-3"><div className="text-sm text-muted-foreground">Regional streams</div><strong>{fmt(markets.reduce((n,m)=>n+m.streams,0))}</strong></div>
        </div>
        {(tour||promo)&&<div className="rounded-lg border p-3 space-y-2"><h3 className="font-semibold">Market opportunities</h3>{tour&&<p className="text-sm">Tour candidate: <strong>{tour.country}</strong> — {fmt(tour.fans)} recorded local fans and no recorded performance. Check venue demand and travel costs before booking.</p>}{promo&&<p className="text-sm">Promotion candidate: <strong>{promo.country}</strong> — {fmt(promo.sales-promo.previous_sales)} more sales than the preceding period.</p>}</div>}
        <Select value={sort} onValueChange={v=>setSort(v as Sort)}><SelectTrigger aria-label="Sort markets"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="sales">Most sales</SelectItem><SelectItem value="streams">Most streams</SelectItem><SelectItem value="fans">Most fans</SelectItem><SelectItem value="growth">Sales growth</SelectItem><SelectItem value="rank">Best current singles rank</SelectItem></SelectContent></Select>
        <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr className="border-b"><th scope="col" className="p-2">Country</th><th scope="col" className="p-2 text-right">Fans</th><th scope="col" className="p-2 text-right">Sales</th><th scope="col" className="p-2 text-right">Streams</th><th scope="col" className="p-2 text-right">Sales change</th><th scope="col" className="p-2 text-right">Singles rank</th></tr></thead><tbody>{sorted.slice(0,expanded?sorted.length:10).map(m=>{const change=salesGrowth(m);return <tr key={m.country} className="border-b"><td className="p-2 font-medium">{m.country}</td><td className="p-2 text-right">{fmt(m.fans)}</td><td className="p-2 text-right">{fmt(m.sales)}</td><td className="p-2 text-right">{fmt(m.streams)}</td><td className="p-2 text-right">{change===null?(m.sales>0?"New":"—"):`${change>0?"+":""}${change.toFixed(1)}%`}</td><td className="p-2 text-right">{m.best_rank===null?"—":`#${m.best_rank}`}</td></tr>})}</tbody></table></div>
        {markets.length>10&&<Button variant="outline" onClick={()=>setExpanded(v=>!v)}>{expanded?"Show top 10":"Show all markets"}</Button>}
      </>}
    </CardContent>
  </Card>;
}
