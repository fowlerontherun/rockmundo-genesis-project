import { Link } from "react-router-dom";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import type { SceneId } from "@/components/game-art/registry";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
export function MediaSocialHeader({title,description,scene,links,portrait}: {title:string; description:string;scene:SceneId;links?:readonly {label:string;to:string}[];portrait?:ReactNode}) {
 return <section aria-label={title} className="rm-game-panel relative isolate min-w-0 overflow-hidden rounded-lg border bg-card text-white">
 <ArtworkImage scene={scene} className="absolute inset-0 -z-20 h-full w-full object-cover" sizes="(max-width:640px) 100vw, 840px" />
 <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/85 to-black/55" />
 <div className="flex flex-wrap items-center gap-4 p-4">{portrait && <div className="w-20 shrink-0">{portrait}</div>}<div className="min-w-0 flex-1 space-y-2"><p className="text-xs font-semibold uppercase tracking-widest text-amber-300">Media / Community</p><h2 className="break-words text-xl font-bold">{title}</h2><p className="text-sm text-slate-200">{description}</p>{links?.length ? <div className="flex flex-wrap gap-2">{links.map(link=><Button key={link.to} asChild variant="secondary" size="sm"><Link to={link.to}>{link.label}</Link></Button>)}</div>:null}</div></div>
 </section>;
}
