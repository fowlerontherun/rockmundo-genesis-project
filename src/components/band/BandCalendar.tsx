import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import type { SceneId } from "@/components/game-art/registry";
import { supabase } from "@/integrations/supabase/client";
import {
  appearanceDetailHref,
  formatFestivalSetTime,
  isFutureFestivalAppearance,
  type BandFestivalAppearance,
} from "@/features/festivals/appearances/bandFestivalAppearances";

function useNext<T>(
  bandId: string,
  profileId: string | null,
  kind: string,
  read: () => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  return useQuery({
    queryKey: ["band-calendar", profileId, bandId, kind],
    staleTime: 60000,
    enabled: !!profileId,
    queryFn: async () => {
      const { data, error } = await read();
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
}
type EventQuery = { isPending: boolean; isError: boolean };
function EventLink({
  to,
  label,
  scene,
  query,
  detail,
}: {
  to: string;
  label: string;
  scene: SceneId;
  query: EventQuery;
  detail?: string;
}) {
  return (
    <Link
      to={to}
      className="relative isolate flex min-h-24 flex-col justify-end overflow-hidden rounded-lg border bg-black p-3 text-xs text-white hover:border-primary"
    >
      <ArtworkImage scene={scene} className="absolute inset-0 -z-20 h-full w-full object-cover" />
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/70 to-transparent" />
      <strong className="text-primary">{label} →</strong>
      <span className="[overflow-wrap:anywhere]">
        {query.isError ? "Unavailable" : query.isPending ? "Loading…" : detail || "Nothing scheduled"}
      </span>
    </Link>
  );
}
function date(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function BandCalendar({
  bandId,
  profileId,
  festivals,
}: {
  bandId: string;
  profileId: string | null;
  festivals: EventQuery & { data?: BandFestivalAppearance[] };
}) {
  const gig = useNext(bandId, profileId, "gig", () =>
    supabase
      .from("gigs")
      .select("scheduled_date,venues!gigs_venue_id_fkey(name)")
      .eq("band_id", bandId)
      .eq("status", "scheduled")
      .gte("scheduled_date", new Date().toISOString())
      .order("scheduled_date")
      .limit(1),
  );
  const tour = useNext(bandId, profileId, "tour", () =>
    supabase
      .from("tours")
      .select("name,start_date,end_date")
      .eq("band_id", bandId)
      .not("status", "in", "(completed,cancelled)")
      .or("cancelled.is.null,cancelled.eq.false")
      .gte("end_date", new Date().toISOString().slice(0, 10))
      .order("start_date")
      .limit(1),
  );
  const rehearsal = useNext(bandId, profileId, "rehearsal", () =>
    supabase
      .from("band_rehearsals")
      .select("scheduled_start,duration_hours")
      .eq("band_id", bandId)
      .in("status", ["scheduled", "in_progress"])
      .gte("scheduled_end", new Date().toISOString())
      .order("scheduled_start")
      .limit(1),
  );
  const release = useNext(bandId, profileId, "release", () =>
    supabase
      .from("releases")
      .select("title,scheduled_release_date,release_status")
      .eq("band_id", bandId)
      .not("release_status", "in", "(released,cancelled,draft)")
      .gte("scheduled_release_date", new Date().toISOString().slice(0, 10))
      .order("scheduled_release_date")
      .limit(1),
  );
  const festival = festivals.data
    ?.filter((item) => item.bandId === bandId && isFutureFestivalAppearance(item))
    .sort((a, b) => a.festivalDate.localeCompare(b.festivalDate))[0];
  return (
    <nav aria-label="Band calendar" className="grid grid-cols-2 gap-2 xl:grid-cols-5">
      <EventLink
        query={rehearsal}
        to="/rehearsals"
        label="Rehearsal"
        scene="rehearsal"
        detail={
          rehearsal.data && date(rehearsal.data.scheduled_start) + " · " + rehearsal.data.duration_hours + "h"
        }
      />
      <EventLink
        query={gig}
        to="/gigs?tab=upcoming"
        label="Next gig"
        scene="arena"
        detail={
          gig.data && [gig.data.venues?.name, date(gig.data.scheduled_date)].filter(Boolean).join(" · ")
        }
      />
      <EventLink
        query={tour}
        to="/tour-manager"
        label="Tour"
        scene="coach"
        detail={
          tour.data && tour.data.name + " · " + date(tour.data.start_date) + " – " + date(tour.data.end_date)
        }
      />
      <EventLink
        query={festivals}
        to={festival ? appearanceDetailHref(festival) : "/festivals"}
        label="Festival"
        scene="festival"
        detail={
          festival &&
          [festival.festivalName, festival.festivalDate, formatFestivalSetTime(festival)].join(" · ")
        }
      />
      <EventLink
        query={release}
        to="/release-manager"
        label="Release"
        scene="vinyl"
        detail={
          release.data?.scheduled_release_date &&
          release.data.title + " · " + date(release.data.scheduled_release_date)
        }
      />
    </nav>
  );
}
