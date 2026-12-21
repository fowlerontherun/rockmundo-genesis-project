import { useState, type ComponentProps } from "react";
import { Link } from "react-router-dom";
import { Users, UserPlus, CalendarDays } from "lucide-react";
import { CharacterPortrait } from "@/components/game-art/GameArtwork";
import { BandMemberDetailDialog } from "@/components/bands/BandMemberDetailDialog";
import { Button } from "@/components/ui/button";
import PanelCard from "@/components/fm/PanelCard";
import type { Database } from "@/integrations/supabase/types";

type Membership = Database["public"]["Tables"]["band_members"]["Row"];
export type SquadMember = NonNullable<ComponentProps<typeof BandMemberDetailDialog>["member"]> &
  Pick<
    Membership,
    | "band_id"
    | "member_status"
    | "chemistry_contribution"
    | "skill_contribution"
    | "instrument_roles"
    | "touring_member_cost"
  >;

function nameOf(member: SquadMember) {
  return (
    member.profiles?.display_name ||
    member.profiles?.username ||
    (member.is_touring_member ? (member.instrument_role || "Touring") + " player" : "Profile unavailable")
  );
}

export function BandSquad({
  members,
  bandId,
  profileId,
  canRecruit,
  loading,
  retry,
}: {
  members: SquadMember[] | null;
  bandId: string;
  profileId: string | null;
  canRecruit: boolean;
  loading: boolean;
  retry: () => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [dialog, setDialog] = useState<string>();
  const roster = members?.filter((m) => m.band_id === bandId);
  const player =
    roster?.find((m) => m.id === selected) ??
    roster?.find((m) => m.profile_id && m.profile_id === profileId) ??
    roster?.[0];
  const actions = (
    <div className="flex flex-wrap gap-3 text-xs text-primary">
      {canRecruit && (
        <Link className="flex items-center gap-1" to={`/bands/${bandId}/recruitment`}>
          <UserPlus size={14} />
          Recruit
        </Link>
      )}
      <Link to="/band/members">Members & roles →</Link>
    </div>
  );
  return (
    <PanelCard
      title={
        <span className="flex items-center gap-2">
          <Users className="text-primary" size={16} />
          Squad
        </span>
      }
      actions={actions}
      bodyClassName="p-0"
    >
      {!roster ? (
        loading ? (
          <p role="status" className="p-4">
            Loading squad…
          </p>
        ) : (
          <p role="alert" className="p-4">
            Roster unavailable.{" "}
            <button className="underline" onClick={retry}>
              Retry
            </button>
          </p>
        )
      ) : !player ? (
        <p className="p-4">No members on the roster.</p>
      ) : (
        <div className="grid min-w-0 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]">
          <div className="max-h-72 min-w-0 overflow-auto">
            <table aria-label="Band members" className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-card text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3">Member</th>
                  <th className="hidden sm:table-cell">Instrument</th>
                  <th>Status</th>
                  <th className="pr-3 text-right">Skill</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((m) => (
                  <tr
                    key={m.id}
                    className={m.id === player.id ? "border-t bg-primary/10" : "border-t hover:bg-muted"}
                  >
                    <th scope="row" className="max-w-44 font-medium">
                      <button
                        aria-pressed={m.id === player.id}
                        onClick={() => {
                          setSelected(m.id);
                          setDialog(undefined);
                        }}
                        className="flex min-h-12 w-full items-center gap-2 border-l-2 border-transparent px-2 py-1 text-left aria-pressed:border-primary aria-pressed:text-primary"
                      >
                        <CharacterPortrait
                          id={m.profile_id ?? m.id}
                          name={nameOf(m)}
                          src={m.profiles?.avatar_url}
                          className="size-9 shrink-0 rounded"
                        />
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {nameOf(m)}
                          <span className="block text-[11px] capitalize text-muted-foreground">
                            {m.is_touring_member ? "Touring" : m.role}
                          </span>
                        </span>
                      </button>
                    </th>
                    <td className="hidden max-w-36 break-words pr-2 capitalize sm:table-cell">
                      {m.instrument_role}
                    </td>
                    <td className="pr-2 capitalize">{m.member_status ?? "Unknown"}</td>
                    <td className="pr-3 text-right font-bold tabular-nums text-[hsl(var(--fm-skill))]">
                      {m.skill_contribution ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <section
            aria-label="Selected musician"
            aria-live="polite"
            className="min-w-0 space-y-3 border-t bg-black/20 p-4 text-xs lg:border-l lg:border-t-0"
          >
            <div className="flex items-center gap-3">
              <CharacterPortrait
                format="portrait"
                className="w-20 shrink-0 rounded-md border"
                id={player.profile_id ?? player.id}
                name={nameOf(player)}
                src={player.profiles?.avatar_url}
              />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
                  {player.is_touring_member ? "Touring musician" : player.role}
                </p>
                <h3 className="text-lg font-bold">{nameOf(player)}</h3>
                <p className="capitalize text-muted-foreground">
                  {[
                    ...new Set(
                      [player.instrument_role, ...(player.instrument_roles ?? []), player.vocal_role].filter(
                        Boolean,
                      ),
                    ),
                  ].join(" · ")}
                </p>
                {player.profiles?.level != null && <p>Level {player.profiles.level}</p>}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-2">
              {Object.entries({
                "Skill contribution": player.skill_contribution,
                "Chemistry contribution": player.chemistry_contribution,
                Membership: player.member_status,
                "Travels with band":
                  player.travels_with_band == null ? null : player.travels_with_band ? "Yes" : "No",
              }).map(([label, val]) => (
                <div className="border-t pt-1" key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-semibold capitalize">{val ?? "—"}</dd>
                </div>
              ))}
            </dl>
            {player.profile_id && player.profiles ? (
              <Button size="sm" variant="outline" onClick={() => setDialog(player.id)}>
                <CalendarDays size={14} />
                Skills & today’s schedule
              </Button>
            ) : (
              <p className="text-muted-foreground">
                {player.is_touring_member &&
                  player.touring_member_cost != null &&
                  "$" + player.touring_member_cost.toLocaleString() + " per week · "}
                Individual schedule unavailable
              </p>
            )}
            {dialog === player.id && player.profile_id && player.profiles && (
              <BandMemberDetailDialog
                member={player}
                currentProfileId={profileId}
                open
                onOpenChange={(open) => {
                  if (!open) setDialog(undefined);
                }}
              />
            )}
          </section>
        </div>
      )}
    </PanelCard>
  );
}
