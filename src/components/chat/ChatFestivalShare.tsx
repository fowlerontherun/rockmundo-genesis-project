import { ChatRecruitmentPicker } from "./ChatRecruitmentShare";
import { ChatAchievementPicker } from "./ChatAchievementShare";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Tent, Plus } from "lucide-react";
import { festivalRoutes } from "@/features/festivals/routes";
import { usePublicFestivalDirectory } from "@/features/festival-company/application/useFestivalLaunch";
import { ChatGigPicker } from "./ChatGigShare";
import { ChatReleasePicker } from "./ChatReleaseShare";

const pattern = /(?:^|\s)\/world\/festivals\/([a-z0-9-]{1,128})(?=\s|$)/gi;
export function festivalSlugsInChat(text: string) {
  return [...new Set(Array.from(text.matchAll(pattern), m => m[1]))].slice(0,2);
}
type Festival = NonNullable<ReturnType<typeof usePublicFestivalDirectory>["data"]>[number];
type PickerProps = { draft: string; onChange: (value: string) => void; profileId?: string | null };

export function ChatFestivalCards({ text }: { text: string }) {
  const slugs = festivalSlugsInChat(text);
  if (!slugs.length) return null;
  return <FestivalCards slugs={slugs} />;
}
function FestivalCards({ slugs }: { slugs: string[] }) {
  const {data, isError} = usePublicFestivalDirectory();
  if (isError) return null;
  return <>{slugs.map(slug => {
    const festival = data?.find(f => f.slug === slug);
    if (!festival) return null;
    const artists = [...new Set((festival.lineup ?? []).map(a => a.artistName).filter(Boolean))].slice(0,3);
    return <Link key={slug} to={festivalRoutes.publicCompany(slug)} className="my-2 flex items-center gap-3 rounded-lg border bg-muted/30 p-2 hover:bg-muted">
      <Tent className="h-8 w-8 shrink-0 text-primary" />
      <div className="min-w-0"><p className="text-[10px] uppercase text-muted-foreground">Festival · {festival.launchStatus.replaceAll("_"," ")}</p>
      <p className="truncate font-semibold text-sm">{festival.name}</p><p className="text-xs">{festival.city}, {festival.country}</p>
      <time className="text-xs text-muted-foreground" dateTime={festival.startsAt}>{new Date(festival.startsAt).toLocaleDateString()}</time>
      {artists.length > 0 && <p className="text-xs">{artists.join(" · ")}</p>}
      <p className="text-xs text-primary">Explore festival and tickets</p></div>
    </Link>;
  })}</>;
}
function FestivalPicker({draft,onChange}: PickerProps) {
  const {data,isLoading,isError} = usePublicFestivalDirectory();
  const [search,setSearch] = useState("");
  const rows = (data ?? []).filter(f => f.name.toLowerCase().includes(search.toLowerCase())).slice(0,20);
  return <div className="space-y-1 p-2">
    <input aria-label="Find a public festival" placeholder="Find a festival" value={search} onChange={e=>setSearch(e.target.value)} maxLength={80} className="w-full rounded border bg-background p-2 text-sm" />
    {isLoading ? <p className="text-xs">Loading festivals…</p> : isError ? <p className="text-xs">Festivals unavailable.</p> : !rows.length ? <p className="text-xs">No public festivals found.</p> : <div className="max-h-36 overflow-y-auto">{rows.map((f: Festival) => {
      const next = (draft.trimEnd()+" "+festivalRoutes.publicCompany(f.slug)).trimStart();
      return <button type="button" key={f.id} disabled={next.length>500} className="block w-full truncate rounded p-2 text-left text-xs hover:bg-muted disabled:opacity-50" onClick={()=>onChange(next)}>{f.name} · {f.city}</button>;
    })}</div>}
  </div>;
}
export function ChatShareMenu(props: PickerProps) {
  const [open,setOpen] = useState(false);
  const [festival,setFestival] = useState(false);
  const select = (v:string) => {props.onChange(v); setOpen(false); setFestival(false);};
  if (!props.profileId) return null;
  return <div className="px-2 py-1">
    <button type="button" aria-expanded={open} className="flex items-center gap-1 rounded p-1 text-xs text-muted-foreground hover:text-foreground" onClick={()=>{setOpen(v=>!v);setFestival(false);}}><Plus className="h-4 w-4"/> Share something</button>
    {open && <div className="rounded border">
      <ChatReleasePicker {...props} onChange={select}/>
      <ChatGigPicker {...props} onChange={select}/>
      <ChatAchievementPicker {...props} onChange={select}/>
      <ChatRecruitmentPicker {...props} onChange={select}/>
      <button type="button" aria-expanded={festival} className="flex items-center gap-1 px-3 py-1 text-xs text-muted-foreground hover:text-foreground" onClick={()=>setFestival(v=>!v)}><Tent className="h-4 w-4"/> Share festival</button>
      {festival && <FestivalPicker {...props} onChange={select}/>}
    </div>}
  </div>;
}
