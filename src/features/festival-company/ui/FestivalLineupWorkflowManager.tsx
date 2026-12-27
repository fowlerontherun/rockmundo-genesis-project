import { provisionalStageLabel } from "@/features/festivals/ui/festivalV2Presentation";
import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { Music2, Star, Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useFestivalArtistProgramme } from "../application/useFestivalArtistProgramme";
import type { ArtistIdentity, FestivalArtistBooking } from "../domain/festivalArtistProgramme";
import { FestivalOwnerNpcActsManager } from "./FestivalOwnerNpcActsManager";
import { SimplifiedFestivalLineupManager } from "./SimplifiedFestivalLineupManager";
import { festivalArtistIdentityKey, useFestivalArtistNames } from "./useFestivalArtistNames";

const artistLabel = (identity: ArtistIdentity) => {
  if (identity.type === "band") return "Confirmed band";
  if (identity.type === "solo") return "Confirmed solo artist";
  return "Festival guest act";
};

const billingLabel = (booking: FestivalArtistBooking) =>
  booking.billingPosition.replaceAll("_", " ");

export function FestivalLineupWorkflowManager({
  festivalCompanyId,
  festivalEditionId,
}: {
  festivalCompanyId: string;
  festivalEditionId: string;
}) {
  const query = useFestivalArtistProgramme(
    festivalCompanyId,
    festivalEditionId,
  );
  const names = useFestivalArtistNames((query.data?.bookings ?? []).map(booking => booking.identity));
  const displayArtist = (identity: ArtistIdentity) => names.data?.get(festivalArtistIdentityKey(identity)) ?? artistLabel(identity);

  if (query.isLoading) {
    return <p role="status">Loading Festival line-up…</p>;
  }

  if (query.isError || !query.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Line-up unavailable</CardTitle>
          <CardDescription>
            The annual Festival line-up could not be loaded.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Refresh this page before inviting acts or reviewing applications. Your
          saved Festival plan has not been changed.
        </CardContent>
      </Card>
    );
  }

  const data = query.data;
  const requiresConfirmedAct = data.issues.some(
    (issue) =>
      issue.blocking && issue.code === "festival_lineup_requires_confirmed_act",
  );
  const confirmed = data.bookings.filter((booking) =>
    ["confirmed", "awaiting_schedule", "scheduled"].includes(booking.status),
  );
  const headliners = confirmed.filter((booking) => booking.billingPosition === "headliner");

  return (
    <div className={uiV2Class ? "space-y-3 min-w-0" : "space-y-4"}>
      <Card className={uiV2Class ? "rm-game-panel overflow-hidden border-primary/30" : "overflow-hidden border-primary/30 bg-primary/5"}>
        <CardHeader className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground">
            Annual Festival bill
          </p>
          <CardTitle className={uiV2Class ? "text-xl" : "text-3xl"}>{data.festivalName}</CardTitle>
          <CardDescription>
            {data.festivalDates.join(" · ") || "Dates to be confirmed"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 text-center">
          <div>
            <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">Headliners</p>
            {headliners.length ? (
              <div className="flex flex-wrap justify-center gap-2">
                {headliners.map((booking) => (
                  <Badge key={booking.id} className="px-4 py-2 text-base">
                    <Star className="mr-2 h-4 w-4" /> {displayArtist(booking.identity)}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-lg font-semibold text-muted-foreground">HEADLINER REQUIRED</p>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {confirmed.filter((booking) => booking.billingPosition !== "headliner").map((booking) => (
              <div key={booking.id} className="rounded-md border bg-background/70 p-3 text-left">
                <p className="font-semibold">{displayArtist(booking.identity)}</p>
                <p className="text-xs capitalize text-muted-foreground">
                  {billingLabel(booking)} · {booking.setMinutes} min set{uiV2Class ? ` · ${booking.status.replaceAll("_"," ")}` : ""}
                </p>
              </div>
            ))}
            {confirmed.length === 0 ? (
              <div className="col-span-full rounded-md border border-dashed p-6 text-sm text-muted-foreground">
                Your poster is empty. Review applications or invite the first act below.
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap justify-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1"><Music2 className="h-4 w-4" /> {confirmed.length} confirmed player acts</span>
            <span className="flex items-center gap-1"><Users className="h-4 w-4" /> {data.playerArtistCount} player acts</span>
            <span>{data.stages.length} stage{data.stages.length === 1 ? "" : "s"}</span>
          </div>
        </CardContent>
      </Card>

      {uiV2Class && <Card className="rm-game-panel min-w-0"><CardHeader className="p-3 pb-1"><CardTitle className="text-base">Artist allocation board</CardTitle><CardDescription>Confirmed bookings with recorded provisional dates and stage assignments. These are not published performance times.</CardDescription></CardHeader><CardContent className="p-3">{confirmed.length ? <div role="region" aria-label="Artist stage allocations" tabIndex={0} className="overflow-x-auto rounded border"><table className="w-full min-w-[580px] text-left text-xs"><thead className="bg-muted text-muted-foreground"><tr>{["Artist","Provisional date","Provisional stage","Set length","Booking status"].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}</tr></thead><tbody className="divide-y">{[...confirmed].sort((a,b) => (a.provisionalDate ?? "9999").localeCompare(b.provisionalDate ?? "9999") || a.id.localeCompare(b.id)).map(booking => <tr key={booking.id}><th scope="row" className="p-2 font-medium">{displayArtist(booking.identity)}</th><td className="p-2">{booking.provisionalDate ?? "Not assigned"}</td><td className="p-2">{provisionalStageLabel(data.stages,booking.provisionalStageId)}</td><td className="p-2 tabular-nums">{booking.setMinutes} min</td><td className="p-2 capitalize">{booking.status.replaceAll("_"," ")}</td></tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">No confirmed bookings to allocate.</p>}{data.issues.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{data.issues.filter(issue=>issue.blocking).length} blocking programme issues · review the existing application and booking controls below.</p>}</CardContent></Card>}
      {requiresConfirmedAct ? (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader>
            <CardTitle>Confirm at least one act</CardTitle>
            <CardDescription>
              Invite a player act or review an application, send a performance offer
              and wait for it to be accepted. One confirmed booking meets this line-up
              requirement; other blocking programme issues still need resolving.
              Automatic fallback can fill remaining Festival slots with suitable NPC acts.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <FestivalOwnerNpcActsManager
        festivalCompanyId={festivalCompanyId}
        festivalEditionId={festivalEditionId}
        festivalDates={data.festivalDates}
        stages={data.stages}
      />

      <SimplifiedFestivalLineupManager
        festivalCompanyId={festivalCompanyId}
        festivalEditionId={festivalEditionId}
        data={data}
      />
    </div>
  );
}
