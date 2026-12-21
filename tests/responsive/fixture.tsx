// Isolated shared-component fixture: no game API, account or production data.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import "@/index.css";
import "@/components/fm/ui-v2.css";
import "@/components/fm/shell-v2.css";
import "@/mobile/theme/tokens.css";
import { uiV2Class } from "@/config/uiV2";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { FMFilterBar } from "@/components/fm/FMFilterBar";
import { DataTable } from "@/components/fm/DataTable";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import type { SceneId } from "@/components/game-art/registry";
import { MobileSectionCard, MobileEntityCard, MobilePageShell } from "@/mobile/components/MobilePrimitives";
import { BottomNav } from "@/mobile/shell/BottomNav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useResponsiveViewport } from "@/mobile/hooks/useResponsiveViewport";

const workspaces: Record<string, {title:string; scene:SceneId}> = {
 dashboard:{title:"Dashboard",scene:"backstage"}, character:{title:"Character & life",scene:"apartment"},
 band:{title:"Band management",scene:"rehearsal"}, writing:{title:"Songwriting",scene:"writing"},
 recording:{title:"Recording and releases",scene:"studio"}, gigs:{title:"Gigs and live performances",scene:"arena"},
 touring:{title:"Tour and travel",scene:"coach"}, education:{title:"Education and skills",scene:"classroom"},
 relationships:{title:"Relationships",scene:"relationships"}, career:{title:"Career and finances",scene:"bank"},
 business:{title:"Business and crafting",scene:"workshop"}, world:{title:"World and cities",scene:"city"},
 festivals:{title:"Festivals",scene:"festival"}, media:{title:"Media and social",scene:"newsroom"},
 companion:{title:"Mobile companion",scene:"backstage"}
};
const workspace = new URLSearchParams(location.search).get("workspace") || "dashboard";
const item = workspaces[workspace] || workspaces.dashboard;
const rows = [{id:"fixture-1",name:"An unusually long performance and recorded activity name",status:"Scheduled",value:"123,456,789.00"},{id:"fixture-2",name:"Studio session",status:"Complete",value:"0.00"}];
function Controls() {
 const [selected,setSelected]=useState("all");
 return <div className="flex min-w-0 flex-wrap gap-2">
  <Select value={selected} onValueChange={setSelected}><SelectTrigger aria-label="Fixture status" className="min-h-11 w-40 max-w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="scheduled">Scheduled</SelectItem></SelectContent></Select>
  <Dialog><DialogTrigger asChild><Button className="min-h-11">Open form</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Fixture form</DialogTitle><DialogDescription>Test keyboard and overflow with no game transactions.</DialogDescription></DialogHeader><label htmlFor="fixture-name">Name</label><Input id="fixture-name" /><Button type="button" className="min-h-11">Save preview</Button></DialogContent></Dialog>
 </div>;
}
function Fixture() {
 const [search,setSearch]=useState("");
 useResponsiveViewport(Boolean(uiV2Class));
 const tableRows=rows.filter(row=>row.name.toLowerCase().includes(search.toLowerCase()));
 const content=<FMPageScaffold className={uiV2Class} title={item.title} subtitle="Synthetic responsive component fixture — not a live account" kpis={[{label:"Example count",value:"123,456"},{label:"Recorded zero",value:"0"},{label:"Unavailable",value:"—"}]} headerActions={<Controls/>}>
 <section className="rm-game-panel rounded-lg border bg-card p-3"><ArtworkImage scene={item.scene} className="h-24 w-full rounded-md object-cover" sizes="480px" /><p className="mt-2 text-sm">Representative shared workspace components with deliberately long labels.</p></section>
 <FMFilterBar search={search} onSearchChange={setSearch} searchPlaceholder="Filter records" />
 <DataTable rows={tableRows} rowKey={row=>row.id} columns={[{key:"name",header:"Activity",width:"55%"},{key:"status",header:"Status"},{key:"value",header:"Recorded figure",align:"right"}]} />
 <MobileSectionCard title="Compact detail" subtitle="Representative mobile card"><MobileEntityCard title={rows[0].name} subtitle="Recorded information" meta={<Button size="sm" variant="outline">Details</Button>}/></MobileSectionCard>
 </FMPageScaffold>;
 if (workspace==="companion") return <div className={"rm-mobile "+(uiV2Class||"")} style={{display:"flex",flexDirection:"column"}}><header className="rm-mobile-header shrink-0 border-b p-3"><strong>RockMundo companion fixture</strong></header><main aria-label="Companion page" className="rm-mobile-scroll flex-1 min-w-0"><div className="rm-companion-content mx-auto max-w-4xl p-3"><MobilePageShell>{content}</MobilePageShell></div></main><footer><BottomNav /></footer></div>;
 return <main className={uiV2Class} style={{minWidth:0,maxWidth:1440,margin:"auto",padding:12}}>{content}</main>;
}
createRoot(document.getElementById("root")!).render(<MemoryRouter initialEntries={["/mobile"]}><Fixture /></MemoryRouter>);
