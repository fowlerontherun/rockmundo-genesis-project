import { resolveVenueArchetype } from "./engine/VenueSceneRegistry";
import { Ticket, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function GigEntryLoading({ onClose, stage = "Preparing the venue", fullscreen = true, venueName, venueType, capacity, reducedMotion = false }: { onClose?: () => void; stage?: string; fullscreen?: boolean; venueName?: string; venueType?: string | null; capacity?: number | null; reducedMotion?: boolean }) {
  const kind = resolveVenueArchetype({ venueName, venueType, capacity });
  const outdoor = kind === "festival" || kind === "beach";
  const large = kind === "arena" || kind === "stadium";
  const sign = { pub: "LIVE AT THE PUB", club: "LIVE TONIGHT", theatre: "THEATRE LIVE", arena: "ARENA ENTRY", stadium: "STADIUM GATES", festival: "FESTIVAL ENTRY", beach: "BEACHSIDE LIVE" }[kind];
  return <section role="status" aria-label="Loading gig" data-venue-entry={kind} className={`${fullscreen ? "fixed inset-0 z-[110]" : "absolute inset-0 z-10"} flex flex-col items-center justify-center overflow-hidden bg-slate-950 p-6 text-white`}>
    {onClose && <Button variant="ghost" size="icon" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] text-white" onClick={onClose} aria-label="Close viewer"><X /></Button>}
    <style>{`@keyframes gig-queue-step { 0%, 100% { transform: translateX(0); } 40%, 70% { transform: translateX(8px); } }`}</style>
    <svg aria-hidden="true" viewBox="0 0 360 180" className="w-full max-w-lg">
      <rect width="360" height="180" rx="12" fill="#181529"/>
      {outdoor ? <><path d="M110 146V65L165 24L220 65V146Z" fill="#514568"/><path d="M205 146V62L270 14L345 62V146Z" fill="#46355e"/><path d="M0 138H360" stroke={kind === "beach" ? "#a68b65" : "#536b43"} strokeWidth="16"/></> : large ? <><path d="M95 146V58Q210 -15 355 58V146Z" fill="#332b42"/>{[115,145,175,205,235,265,295,325].map(x => <path key={x} d={`M${x} 57V146`} stroke="#514864" strokeWidth="4"/>)}</> : <><rect x="130" y="22" width="218" height="124" fill={kind === "pub" ? "#654438" : kind === "theatre" ? "#563b4a" : "#332b42"}/>{[42,63,84,105,126].map(y => <path key={y} d={`M130 ${y}H348`} stroke="#ffffff" opacity=".08"/>)}{kind === "theatre" && <path d="M235 146V77Q287 22 339 77V146" fill="none" stroke="#c4a76b" strokeWidth="5"/>}{kind === "pub" && <rect x="148" y="74" width="60" height="44" rx="4" fill="#b48a45"/>}</>}
      <rect x="247" y="65" width="80" height="81" fill="#56357b" stroke="#c084fc" strokeWidth="2"/>
      <rect x="157" y="30" width="175" height="25" rx="3" fill="#111827"/>
      <text x="244" y="47" fill="#e9d5ff" fontSize="12" textAnchor="middle" letterSpacing="2">{sign}</text>
      <rect x="300" y="91" width="15" height="9" rx="2" fill="#86efac" className={reducedMotion ? "" : "motion-safe:animate-pulse"}/>
      <path d="M0 146H360V180H0Z" fill="#242233"/>
      {Array.from({length:large || outdoor ? 10 : kind === "pub" ? 6 : 9}, (_, i) => <g key={i} transform={`translate(${280-i*29},${99+i*2})`}>
        <g className={reducedMotion ? "" : "motion-safe:animate-[gig-queue-step_2.4s_ease-in-out_infinite]"} style={{ animationDelay: `${i * 130}ms` }}>
        <path d="M-6 24L-7 47M6 24L8 47" stroke="#111827" strokeWidth="7" strokeLinecap="round"/>
        <rect x="-11" y="-1" width="22" height="29" rx="7" fill={["#6366a1","#77516d","#555967"][i%3]}/>
        <circle cy="-10" r="8" fill={["#c99d83","#875b48","#e3b99a"][i%3]}/>
        <path d="M8 6L16 15" stroke="#b38b75" strokeWidth="4" strokeLinecap="round"/>
        <rect x="13" y="11" width="12" height="7" rx="1" fill="#f5e7be" className={reducedMotion ? "" : "motion-safe:animate-pulse"}/>
        </g>
      </g>)}
    </svg>
    <p className="mt-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-purple-300"><Ticket className="h-4 w-4" /> RockMundo Live</p>
    <h2 className="mt-2 text-center text-2xl font-bold">Doors are opening…</h2>
    <p className="mt-2 text-center text-sm text-slate-300">{stage}</p>
    {venueName && <p className="mt-1 max-w-full truncate text-sm font-medium text-purple-200">{venueName}</p>}
    <div className="mt-5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/15"><div className={`h-full w-1/2 rounded-full bg-purple-400 ${reducedMotion ? "" : "motion-safe:animate-pulse"}`} /></div>
    <p className="mt-3 text-xs text-slate-400">Checking tickets • Getting the show ready</p>
  </section>;
}
