import { Link } from "react-router-dom";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import type { Database } from "@/integrations/supabase/types";
import { bandOverviewMetrics } from "@/lib/bandOverviewMetrics";

type Band = Pick<
  Database["public"]["Tables"]["bands"]["Row"],
  | "total_fans"
  | "morale"
  | "chemistry_level"
  | "fame"
  | "band_balance"
  | "performance_count"
  | "primary_genre"
  | "genre"
  | "is_solo_artist"
  | "status"
  | "logo_url"
>;

export function BandHighlights({
  band,
  title,
  children,
}: {
  band: Band;
  title: string;
  children: React.ReactNode;
}) {
  const metrics = bandOverviewMetrics(band, null);
  const stats = [
    ["Fame", metrics.fame, "/band/fame"],
    ["Fans", band.total_fans?.toLocaleString() ?? "—", "/band/fame"],
    ["Performances", metrics.performances, "/band/history"],
    ["Chemistry", metrics.chemistry, "/band/chemistry"],
    ["Morale", band.morale?.toLocaleString() ?? "—", "/band/chemistry"],
    ["Band balance", metrics.balance, "/band/finances"],
  ];
  return (
    <div className="relative isolate overflow-hidden rounded-lg border bg-black text-white">
      <ArtworkImage
        scene={band.is_solo_artist ? "club" : "stadium"}
        className="absolute inset-0 -z-20 h-full w-full object-cover"
      />
      <span className="absolute inset-0 -z-10 bg-gradient-to-r from-black/95 via-black/45 to-black/85" />
      <div className="flex flex-wrap items-center gap-4 p-4 md:p-6">
        {band.logo_url && (
          <ArtworkImage className="h-20 w-20 rounded-md bg-black/50 object-contain" src={band.logo_url} />
        )}
        <div className="min-w-0 flex-1 basis-44">
          <p className="text-[10px] font-bold uppercase tracking-[.2em] text-primary">
            {band.is_solo_artist ? "Solo artist" : "Band"} · {band.status}
          </p>
          <h2 className="my-1 text-3xl font-black tracking-tight [overflow-wrap:anywhere] md:text-4xl">
            {title}
          </h2>
          <p className="text-sm">{band.primary_genre || band.genre || "Genre unset"}</p>
        </div>
        {children}
      </div>
      <div className="grid grid-cols-3 border-t border-white/20 bg-black/75 sm:grid-cols-6">
        {stats.map(([label, value, to]) => (
          <Link
            key={label}
            className="min-w-0 border-r border-white/15 p-2 hover:bg-primary/10 md:p-3"
            to={to}
          >
            <span className="text-[11px] text-white/75">{label}</span>
            <strong className="block text-sm tabular-nums text-primary [overflow-wrap:anywhere] md:text-base">
              {value}
            </strong>
          </Link>
        ))}
      </div>
    </div>
  );
}
