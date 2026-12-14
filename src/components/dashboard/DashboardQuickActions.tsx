import { Calendar, GraduationCap, Guitar, Mic2, Music2, Disc3 } from "lucide-react";
import { Link } from "react-router-dom";

export const DASHBOARD_QUICK_ACTIONS = [
  { label: "Write a song", to: "/songwriting", icon: Music2 },
  { label: "Rehearse", to: "/rehearsals", icon: Guitar },
  { label: "Record music", to: "/recording-studio", icon: Disc3 },
  { label: "Book a gig", to: "/gig-booking", icon: Mic2 },
  { label: "Learn a skill", to: "/education", icon: GraduationCap },
  { label: "Book an activity", to: "/schedule/book", icon: Calendar },
] as const;

export function DashboardQuickActions() {
  return <section aria-label="Quick actions" className="space-y-2">
    <h2 className="text-sm font-semibold">Quick actions</h2>
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
      {DASHBOARD_QUICK_ACTIONS.map(({ label, to, icon: Icon }) => (
        <Link key={to} to={to} className="flex min-w-0 items-center gap-2 min-h-14 rounded-xl border border-border/60 bg-card p-3 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10"><Icon className="h-5 w-5 text-primary" aria-hidden="true" /></span>
          <span className="min-w-0 break-words">{label}</span>
        </Link>
      ))}
    </div>
  </section>;
}
