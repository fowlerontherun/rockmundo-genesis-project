import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Guitar, MapPin, Music } from "lucide-react";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { getPublicProfileDetail } from "@/services/publicProfileDetail";
import { chatArtistPreview } from "./chatArtistPreview";

export function ChatArtistPreview({ viewer, target, onNavigate }: { viewer: string; target: string; onNavigate: () => void }) {
  const { userId, profileId } = useActiveProfile();
  const enabled = !!userId && profileId === viewer && target !== viewer;
  const query = useQuery({
    queryKey: ["chat-artist-preview", userId, viewer, target],
    enabled,
    queryFn: async () => chatArtistPreview(await getPublicProfileDetail(target, viewer), target),
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });
  if (!enabled) return null;
  if (query.isFetching) return <p className="text-xs text-muted-foreground" role="status">Checking artist details…</p>;
  if (query.isError || query.isPlaceholderData || query.fetchStatus !== "idle" || !query.data) return null;
  const artist = query.data;
  if (!artist.city && !artist.instrument && !artist.bands.length && !artist.badges.length && artist.gigs === null && artist.releases === null) return null;
  return <section aria-label="Public artist information" className="space-y-2 rounded-lg border bg-muted/30 p-2">
    <h4 className="flex items-center gap-1 text-xs font-semibold"><Music className="h-3.5 w-3.5" aria-hidden="true"/> Artist snapshot</h4>
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {artist.city && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" aria-hidden="true"/>{artist.city}</span>}
      {artist.instrument && <span className="inline-flex items-center gap-1"><Guitar className="h-3 w-3" aria-hidden="true"/>{artist.instrument}</span>}
    </div>
    {artist.bands.length > 0 && <div className="space-y-1">
      <p className="text-[10px] font-medium text-muted-foreground">Listed bands / artists</p>
      {artist.bands.map(band => <div key={band.id} className="rounded border bg-background px-2 py-1">
        <Link to={`/band/${band.id}`} onClick={onNavigate} className="block break-words text-xs font-semibold hover:underline">{band.name}</Link>
        {(band.genre || band.role) && <p className="break-words text-[10px] text-muted-foreground">{[band.genre,band.role].filter(Boolean).join(" · ")}</p>}
      </div>)}
      {artist.moreBands > 0 && <p className="text-[10px] text-muted-foreground">+{artist.moreBands} more listed on player profile</p>}
    </div>}
    {(artist.gigs !== null || artist.releases !== null) && <div className="flex flex-wrap gap-2 text-xs">
      {artist.gigs !== null && <span>{artist.gigs.toLocaleString()} gigs</span>}
      {artist.releases !== null && <span>{artist.releases.toLocaleString()} releases</span>}
    </div>}
    {artist.badges.length > 0 && <div className="flex flex-wrap gap-1" aria-label="Public profile badges">{artist.badges.map(badge => <span key={badge} className="rounded border bg-background px-1.5 py-0.5 text-[10px] break-words">{badge}</span>)}</div>}
  </section>;
}
