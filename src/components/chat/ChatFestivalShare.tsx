import { Link } from "react-router-dom";
import { Tent } from "lucide-react";
import { festivalRoutes } from "@/features/festivals/routes";
import { usePublicFestivalDirectory } from "@/features/festival-company/application/useFestivalLaunch";

const pattern = /(?:^|\s)\/world\/festivals\/([a-z0-9-]{1,128})(?=\s|$)/gi;
export function festivalSlugsInChat(text: string) {
  return [...new Set(Array.from(text.matchAll(pattern), m => m[1]))].slice(0,2);
}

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
