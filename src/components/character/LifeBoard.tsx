import { lazy, Suspense, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { Guitar, HeartPulse, Music, Star, Trophy, Users } from "lucide-react";
import { ArtworkImage, CharacterPortrait } from "@/components/game-art/GameArtwork";
import { LinkedPanel } from "@/components/fm/LinkedPanel";
import type { PlayerAttributes, PlayerProfile, SkillProgressRow } from "@/hooks/useGameData";
import type { PlayerEquipment } from "@/hooks/useEquipmentStore";
import { destinations } from "./lifeDestinations";
import { GearArtwork } from "./GearArtwork";

const PortraitLineup = lazy(() => import("@/components/band/PortraitLineup"));
const musical = [
  "musicality",
  "rhythm_sense",
  "vocal_talent",
  "technical_mastery",
  "stage_presence",
  "crowd_engagement",
] as const;
type Props = {
  profile: Pick<
    PlayerProfile,
    "id" | "avatar_url" | "level" | "health" | "energy" | "mood" | "fans" | "fame" | "experience"
  >;
  name: string;
  birthday: string;
  xp?: number | null;
  activity: string;
  attributes?: Partial<PlayerAttributes> | null;
  skills: SkillProgressRow[];
  equipped: PlayerEquipment[];
  gearStatus?: string;
  summary: Record<
    "clothes" | "homes" | "garage" | "inventory" | "education" | "family" | "contacts" | "badges",
    string
  >;
};
const value = (n?: number | null) => n?.toLocaleString() ?? "—";

export function LifeBoard({
  profile,
  name,
  birthday,
  xp,
  activity,
  attributes,
  skills,
  equipped,
  gearStatus,
  summary,
}: Props) {
  const [showModel, setShowModel] = useState(false);
  const members = useMemo(
    () => [{ id: profile.id, profileId: profile.id, name, photoUrl: profile.avatar_url, instrument: null }],
    [profile.id, name, profile.avatar_url],
  );
  const captions = {
    Wardrobe: summary.clothes,
    Inventory: summary.inventory,
    Housing: summary.homes,
    Garage: summary.garage,
  };
  return (
    <section
      aria-label="Character statistics"
      className="rm-ui-v2 space-y-2 text-foreground tabular-nums [overflow-wrap:anywhere]"
    >
      <div className="relative isolate flex flex-wrap items-center gap-4 overflow-hidden rounded-lg border bg-black p-4 text-white">
        <ArtworkImage scene="backstage" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/95 via-black/65 to-black/80" />
        <CharacterPortrait
          id={profile.id}
          name={name}
          src={profile.avatar_url}
          format="portrait"
          className="w-24 shrink-0 rounded-md border border-primary/60 md:w-32"
        />
        <div className="min-w-0 flex-1 basis-40">
          <p className="text-[10px] font-bold uppercase tracking-[.22em] text-primary">
            My life · Artist profile
          </p>
          <h2 className="my-1 text-3xl font-black tracking-tight md:text-4xl">{name}</h2>
          <p className="text-xs">{birthday}</p>
          <button
            className="mt-3 rounded border border-primary/60 bg-black/70 px-3 py-2 text-xs font-semibold text-primary"
            aria-expanded={showModel}
            onClick={() => setShowModel(!showModel)}
          >
            {showModel ? "Hide stage look" : "Preview stage look"}
          </button>
        </div>
        <Link
          to="/progression"
          className="min-w-0 flex-auto rounded-md border border-white/20 bg-black/60 p-4 text-xs md:max-w-xs"
        >
          Career level{" "}
          <strong className="float-right text-primary">
            {profile.level == null ? "—" : profile.level + "/100"}
          </strong>
          {profile.level != null && (
            <progress
              className="my-2 block h-2 w-full accent-[hsl(var(--fm-accent))]"
              aria-label="Career level"
              value={profile.level}
              max={100}
            />
          )}
          <span className="block">{value(profile.experience)} experience · Progression →</span>
        </Link>
      </div>
      {showModel && (
        <div className="rounded-lg border bg-card p-3">
          <Suspense fallback={<p role="status">Loading stage look…</p>}>
            <PortraitLineup solo members={members} />
          </Suspense>
        </div>
      )}
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        <LinkedPanel title="Musical attributes" icon={Music} to="/skills">
          <table className="w-full text-left">
            <tbody>
              {musical.map((key) => (
                <tr className="border-b last:border-0" key={key}>
                  <th scope="row" className="py-1 font-medium capitalize">
                    {key.replaceAll("_", " ")}
                  </th>
                  <td className="text-right font-bold text-[hsl(var(--fm-skill))]">
                    {value(attributes?.[key])}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Link to="/skills" className="flex justify-between text-foreground">
            Skill XP <strong>{value(xp)}</strong>
          </Link>
        </LinkedPanel>
        <LinkedPanel title="Equipped gear" icon={Guitar} to="/gear?tab=equipped">
          {gearStatus ??
            (equipped.length
              ? equipped.slice(0, 3).map((item) => (
                  <Link
                    key={item.id}
                    to="/gear?tab=equipped"
                    className="flex items-center gap-3 rounded-md bg-black/20 hover:text-primary"
                  >
                    <GearArtwork {...item.equipment} />
                    <span>
                      <strong className="block text-foreground">{item.equipment.name}</strong>
                      {item.equipment.category} ·{" "}
                      {item.condition == null ? "Unknown condition" : item.condition + "%"}
                    </span>
                  </Link>
                ))
              : "No personal gear equipped")}
          <Link className="text-primary" to="/gear?tab=inventory">
            Manage equipment →
          </Link>
        </LinkedPanel>
        <div className="grid min-w-0 gap-2">
          <LinkedPanel title="Wellness" icon={HeartPulse} to="/wellness">
            {Object.entries({ Health: profile.health, Energy: profile.energy, Mood: profile.mood }).map(
              ([label, n]) => (
                <div key={label} className="grid grid-cols-[4rem_1fr_3rem] items-center gap-2">
                  {label}
                  {n == null ? (
                    <span>Unavailable</span>
                  ) : (
                    <>
                      <progress
                        aria-label={label}
                        className="h-2 w-full accent-[hsl(var(--fm-good))]"
                        max={100}
                        value={n}
                      />
                      <b className="text-right text-foreground">{n}%</b>
                    </>
                  )}
                </div>
              ),
            )}
            <Link to="/schedule/current">Current activity · {activity}</Link>
          </LinkedPanel>
          <LinkedPanel title="Reputation" icon={Star} to="/home?tab=fame">
            <div className="flex flex-wrap justify-between gap-2 text-sm text-foreground">
              <span>{value(profile.fame)} fame</span>
              <span>{value(profile.fans)} fans</span>
            </div>
            <Link to="/achievements" className="text-primary">
              {summary.badges} →
            </Link>
          </LinkedPanel>
        </div>
      </div>
      <nav aria-label="My Life" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {destinations.map(([label, path, scene]) =>
          label === "Character" || label === "Wellness" || label === "Gear" ? null : (
            <Link
              key={path}
              to={path}
              className="relative isolate flex min-h-28 flex-col justify-end overflow-hidden rounded-lg border bg-black p-3 text-xs text-white hover:border-primary"
            >
              <ArtworkImage scene={scene} className="absolute inset-0 -z-20 h-full w-full object-cover" />
              <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/60 to-transparent" />
              <strong className="text-sm text-primary">{label}</strong>
              {captions[label]}
            </Link>
          ),
        )}
      </nav>
      <div className="grid gap-2 md:grid-cols-2">
        <LinkedPanel title="Skills & education" icon={Trophy} to="/education">
          <span>{summary.education}</span>
          {skills.map((skill) => (
            <Link key={skill.id} to="/skills" className="flex justify-between gap-3 capitalize">
              {skill.skill_slug.replace(/[-_]/g, " ")}
              <b className="text-[hsl(var(--fm-skill))]">Lv {value(skill.current_level)}</b>
            </Link>
          ))}
        </LinkedPanel>
        <LinkedPanel title="Relationships & family" icon={Users} to="/social/relationships">
          <Link to="/social/relationships">{summary.contacts}</Link>
          <Link to="/family/timeline">{summary.family} · Family timeline →</Link>
          <div className="flex flex-wrap gap-4 border-t pt-2 text-primary">
            <Link to="/legacy">Legacy</Link>
            <Link to="/finances">Personal finances</Link>
            <Link to="/clothing-shop">Clothing shop</Link>
          </div>
        </LinkedPanel>
      </div>
    </section>
  );
}
