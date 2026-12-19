import { Link } from "react-router-dom";
import { CalendarClock, Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import {
  appearanceDetailHref,
  formatFestivalSetTime,
  isFutureFestivalAppearance,
} from "@/features/festivals/appearances/bandFestivalAppearances";
import { useMyBandFestivalAppearances } from "@/features/festivals/appearances/useMyBandFestivalAppearances";
import { festivalCountdown, festivalLocalToday, type ArtistInboxCounts } from "./festivalGuidance";

const jump = [
  { key: "offers", label: "Offers to answer", href: "#festival-offers" },
  { key: "invitations", label: "Invitations to answer", href: "#festival-invitations" },
  { key: "applications", label: "Applications with an offer", href: "#festival-applications" },
] as const;

/** What needs a reply and which Festival dates are coming up, before the long lists. */
export function FestivalArtistGlance({ waiting }: { waiting: ArtistInboxCounts }) {
  const { profileId } = useActiveProfile();
  const appearances = useMyBandFestivalAppearances(profileId);
  const upcoming = (appearances.data ?? [])
    .filter((appearance) => isFutureFestivalAppearance(appearance))
    .sort((a, b) => a.festivalDate.localeCompare(b.festivalDate))
    .slice(0, 3);
  const total = waiting.invitations + waiting.offers + waiting.applications;

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Card className={total > 0 ? "border-primary/40 bg-primary/5" : undefined}>
        <CardContent className="space-y-2 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Inbox className="h-4 w-4" aria-hidden="true" /> Waiting for your reply
          </h2>
          {total === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing needs an answer right now.</p>
          ) : (
            <ul className="space-y-1">
              {jump.filter((item) => waiting[item.key] > 0).map((item) => (
                <li key={item.key}>
                  <a href={item.href} className="flex min-h-11 items-center justify-between gap-2 rounded-md border bg-background px-3 text-sm font-medium hover:border-primary">
                    {item.label} <Badge>{waiting[item.key]}</Badge>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-2 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarClock className="h-4 w-4" aria-hidden="true" /> Your next Festival dates
          </h2>
          {appearances.isLoading ? (
            <p role="status" className="text-sm text-muted-foreground">Loading your Festival dates…</p>
          ) : appearances.isError ? (
            <p className="text-sm text-muted-foreground">Your Festival dates could not be loaded. Your bookings are still listed below.</p>
          ) : upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No confirmed Festival dates yet. Apply below or answer an invitation.</p>
          ) : (
            <ul className="space-y-1">
              {upcoming.map((appearance) => (
                <li key={appearance.bookingId}>
                  <Link to={appearanceDetailHref(appearance)} className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 rounded-md border bg-background px-3 py-1.5 text-sm hover:border-primary">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{appearance.festivalName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {appearance.bandName} · {appearance.stageName ?? "Stage to be announced"} · {formatFestivalSetTime(appearance)}
                      </span>
                    </span>
                    <Badge variant="secondary">
                      {festivalCountdown(appearance.festivalDate, appearance.festivalDate, festivalLocalToday(appearance.venueTimezone)).label
                        .replace("Starts in", "In").replace("Starts tomorrow", "Tomorrow").replace("On today", "Today")}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
