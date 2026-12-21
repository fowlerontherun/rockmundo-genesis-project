import "@/components/fm/ui-v2.css";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  ChevronRight,
  Disc3,
  Guitar,
  Heart,
  Mic2,
  Newspaper,
  Target,
  Trophy,
} from "lucide-react";
import PanelCard from "@/components/fm/PanelCard";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { actionScene } from "@/components/game-art/registry";
import { DASHBOARD_QUICK_ACTIONS } from "./DashboardQuickActions";

type Slot = "band" | "gig" | "session" | "skills" | "contacts" | "events" | "news";
export interface BoardProps {
  artist: {
    name?: string | null;
    city?: string | null;
    level?: number | null;
    fans?: number | null;
    fame?: number | null;
    xp?: number | null;
  };
  objectives: ReactNode;
  messages: Partial<Record<Slot, string>>;
  band?: { name: string; primary_genre: string | null; logo_url: string | null };
  gig?: {
    scheduled_date: string;
    tickets_sold: number | null;
    venues: { name: string; capacity: number | null } | null;
  };
  session?: {
    scheduled_start: string;
    scheduled_end: string;
    status: string;
    songs: { title: string | null } | null;
  };
  events?: { title: string; scheduled_start: string; status: string }[];
  skills?: { skill_slug: string; current_level: number | null }[];
  contacts?: { entity_b_name: string; trust_score: number }[];
  news?: { title: string; href?: string | null }[];
}

function Panel({
  title,
  icon: Icon,
  to,
  children,
}: {
  title: string;
  icon: typeof Heart;
  to: string;
  children: ReactNode;
}) {
  return (
    <PanelCard
      className="min-w-0"
      bodyClassName="grid gap-1.5 text-xs text-muted-foreground [overflow-wrap:anywhere]"
      title={
        <Link to={to} className="flex items-center gap-2 hover:text-primary">
          <Icon size={15} className="text-primary" />
          {title}
          <ChevronRight size={14} />
        </Link>
      }
    >
      {children}
    </PanelCard>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const count = (value?: number | null) => value?.toLocaleString() ?? "—";

export function TodayBoard({
  artist,
  objectives,
  messages,
  band,
  gig,
  session,
  events,
  skills,
  contacts,
  news,
}: BoardProps) {
  const current = events?.find((event) => event.status === "in_progress");
  const upcoming = events?.filter((event) => event.status === "scheduled") ?? [];
  const focus = current ?? upcoming[0];
  const capacity = gig?.venues?.capacity;
  const start = Date.parse(session?.scheduled_start ?? "");
  const end = Date.parse(session?.scheduled_end ?? "");
  const active = session?.status === "in_progress";
  return (
    <section aria-label="Today at a glance" className="rm-ui-v2 space-y-2 text-foreground tabular-nums">
      <div className="relative isolate grid items-end gap-4 overflow-hidden rounded-lg border bg-black p-4 text-white md:grid-cols-[3fr_2fr] md:p-6">
        <ArtworkImage
          scene={band ? "arena" : "club"}
          className="absolute inset-0 -z-20 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/95 via-black/30 to-black/70" />
        <Link
          to={band ? "/band" : "/hub/character"}
          className="flex min-w-0 items-center gap-4 [overflow-wrap:anywhere]"
        >
          {band?.logo_url && (
            <ArtworkImage src={band.logo_url} className="h-16 w-16 rounded-md bg-black/60 object-contain" />
          )}
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[.2em] text-primary">
              {messages.band ?? (band ? band.primary_genre || "My band" : "Solo artist")}
            </div>
            <h2 className="my-1 text-3xl font-black tracking-tight md:text-4xl">
              {band?.name || artist.name || "My character"}
            </h2>
            <div className="text-xs">{[band && artist.name, artist.city].filter(Boolean).join(" · ")}</div>
          </div>
        </Link>
        <Link to="/schedule" className="min-w-0 rounded-md border-l-2 border-primary bg-black/75 p-3 text-xs">
          <div className="text-[10px] font-bold uppercase tracking-widest text-primary">
            {current ? "In progress" : "Next activity"}
          </div>
          <strong className="block truncate py-1 text-base">
            {messages.events ?? focus?.title ?? "No upcoming activity"}
          </strong>
          {focus ? when(focus.scheduled_start) : "Open schedule →"}
        </Link>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <Panel title="Next gig" icon={Mic2} to="/band/gigs">
          {messages.gig ??
            (gig ? (
              <>
                <strong className="text-sm text-foreground">{gig.venues?.name ?? "Venue unavailable"}</strong>
                {when(gig.scheduled_date)}
                <div>
                  {count(gig.tickets_sold)} tickets sold · {count(capacity)} capacity
                </div>
                {capacity != null && capacity > 0 && gig.tickets_sold != null && (
                  <progress
                    aria-label="Tickets sold"
                    className="h-2 w-full accent-[hsl(var(--fm-good))]"
                    max={capacity}
                    value={gig.tickets_sold}
                  />
                )}
              </>
            ) : (
              <Link to="/gig-booking">No upcoming gig · Browse venues →</Link>
            ))}
        </Panel>
        <Panel title="Objectives" icon={Target} to="/home?tab=goals">
          {objectives}
        </Panel>
        <Panel title="Recording" icon={Disc3} to="/recording-studio">
          {messages.session ??
            (session ? (
              <>
                <strong className="text-sm text-foreground">
                  {session.songs?.title || "Studio session"}
                </strong>
                {active ? "In progress · Ends " : "Scheduled · "}
                {when(active ? session.scheduled_end : session.scheduled_start)}
                {active && end > start && (
                  <progress
                    className="h-2 w-full accent-[hsl(var(--fm-accent))]"
                    aria-label="Scheduled recording time elapsed"
                    max={end - start}
                    value={Math.min(end - start, Math.max(0, Date.now() - start))}
                  />
                )}
              </>
            ) : (
              <Link to="/recording-studio">No active session · Find a studio →</Link>
            ))}
        </Panel>
        <Panel title="Career" icon={Trophy} to="/home?tab=fame">
          <div className="flex flex-wrap justify-between gap-2">
            {Object.entries({ Level: artist.level, Fame: artist.fame, Fans: artist.fans }).map(
              ([label, value]) => (
                <div key={label}>
                  {label}
                  <strong className="block text-lg text-foreground">{count(value)}</strong>
                </div>
              ),
            )}
          </div>
        </Panel>
        <Panel title="Skills" icon={Guitar} to="/skills">
          {messages.skills ??
            skills?.map((skill) => (
              <div className="flex justify-between gap-2 capitalize" key={skill.skill_slug}>
                {skill.skill_slug.replace(/[-_]/g, " ")}
                <b className="shrink-0 text-[hsl(var(--fm-skill))]">Lv {count(skill.current_level)}</b>
              </div>
            ))}
          <Link to="/skills">{count(artist.xp)} skill XP available</Link>
        </Panel>
        <Panel title="Relationships" icon={Heart} to="/social/relationships">
          {messages.contacts ??
            (contacts?.length
              ? contacts.map((person, i) => (
                  <div key={i} className="flex justify-between gap-2">
                    {person.entity_b_name}
                    <b className="shrink-0 text-foreground">Trust {person.trust_score}</b>
                  </div>
                ))
              : "No connections yet")}
        </Panel>
        <Panel title="Upcoming schedule" icon={CalendarDays} to="/schedule">
          {messages.events ??
            (upcoming.length
              ? upcoming.slice(0, 3).map((event) => (
                  <div key={event.scheduled_start + event.title}>
                    <span className="text-primary">{when(event.scheduled_start)}</span> · {event.title}
                  </div>
                ))
              : "Nothing booked in the next seven days")}
        </Panel>
        <div className="min-w-0 xl:col-span-2 [&>section]:h-full">
          <Panel title="World news" icon={Newspaper} to="/todays-news">
            {messages.news ??
              (news?.length
                ? news.slice(0, 3).map((item, i) => (
                    <Link key={i} className="truncate hover:text-primary" to={item.href || "/world-pulse"}>
                      › {item.title}
                    </Link>
                  ))
                : "No headlines available")}
          </Panel>
        </div>
      </div>
      <nav aria-label="Quick actions" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {DASHBOARD_QUICK_ACTIONS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="relative isolate flex min-h-24 items-end gap-1 overflow-hidden rounded-md border bg-black p-2 text-xs font-bold text-white hover:border-primary"
          >
            <ArtworkImage
              scene={
                actionScene(to) ??
                (to === "/songwriting"
                  ? "writing"
                  : to === "/rehearsals"
                    ? "rehearsal"
                    : to === "/recording-studio"
                      ? "studio"
                      : "city")
              }
              className="absolute inset-0 -z-20 h-full w-full object-cover"
            />
            <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/50 to-transparent" />
            <Icon size={16} className="shrink-0 text-primary" />
            {label}
          </Link>
        ))}
      </nav>
    </section>
  );
}
