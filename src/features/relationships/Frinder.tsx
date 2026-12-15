import { useState } from "react";
import { Heart, Music } from "lucide-react";
import { Button } from "@/components/ui/button";

const people = [
  ["Maya", 29, "Session drummer", "Music", "I collect backstage passes and always pack a spare pair of sticks.", "Touring together", "Our recording schedules might clash."],
  ["Eli", 32, "Baker", "Outside music", "Early mornings, long walks and a kitchen full of friends.", "Quiet days at home", "Late shows can mean missing breakfast together."],
  ["June", 34, "Sound engineer", "Music", "I love a tiny venue with a great sound desk. Sunday is for climbing.", "Studio time together", "I spend festival season on the road."],
  ["Sam", 27, "Veterinary nurse", "Outside music", "Two rescue dogs and room for one more. Looking for someone who wants a family.", "Family weekends", "My shifts make spontaneous trips difficult."],
  ["Alex", 30, "Jazz pianist", "Music", "Send me a melody and I’ll find the chords. I prefer small clubs to arenas.", "Writing duets", "Evenings are usually booked."],
  ["Nia", 31, "Illustrator", "Outside music", "I sketch every city I visit. My favourite dates start in a gallery.", "Flexible travel", "Deadlines sometimes take over the weekend."],
] as const;

export function Frinder({ profileId }: { profileId: string }) {
  const key = "frinder:preview:v1:" + profileId;
  const [saved, setSaved] = useState<string[]>(() => {
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(list) ? list.filter(x => people.some(p => p[0] === x)) : [];
    } catch { return []; }
  });
  const [temporary, setTemporary] = useState(false);
  const [filter, setFilter] = useState("Everyone");
  const [index, setIndex] = useState(0);
  const deck = people.filter(p => filter === "Everyone" || filter === p[3] || (filter === "Saved" && saved.includes(p[0])));
  const person = deck[index % deck.length];
  const liked = person && saved.includes(person[0]);
  function toggle(name: string) {
    const next = saved.includes(name) ? saved.filter(x => x !== name) : [...saved, name];
    setSaved(next);
    try { localStorage.setItem(key, JSON.stringify(next)); setTemporary(false); }
    catch { setTemporary(true); }
  }
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h2 className="flex items-center gap-2 text-2xl font-bold"><Heart className="text-pink-500"/> Frinder <span className="text-xs text-muted-foreground">NPC preview</span></h2>
      <p className="text-sm text-muted-foreground">Explore fictional profiles. Saves stay on this browser for this character. No likes are sent or relationships started.</p>
      <div className="flex flex-wrap gap-2">
        {["Everyone", "Music", "Outside music", "Saved"].map(item => (
          <Button key={item} size="sm" variant={filter === item ? "default" : "outline"} aria-pressed={filter === item}
            onClick={() => { setFilter(item); setIndex(0); }}>{item}{item === "Saved" && " · " + saved.length}</Button>
        ))}
      </div>
      {person ? (
        <article aria-live="polite" className="space-y-5 rounded-2xl border bg-gradient-to-br from-pink-500/10 to-purple-500/10 p-5">
          <div><h3 className="text-xl font-semibold">{person[0]}, {person[1]}</h3>
            <p className="flex items-center gap-2 text-sm">{person[3] === "Music" && <Music size={16}/>}{person[2]} · {person[3]}</p></div>
          <p>{person[4]}</p>
          <div className="space-y-1 text-sm"><p className="font-semibold">{person[5]}</p><p>{person[6]}</p></div>
          <div className="flex gap-2">
            <Button className="flex-1" variant="outline" disabled={deck.length < 2} onClick={() => setIndex(i => (i+1)%deck.length)}>Next profile</Button>
            <Button className="flex-1" aria-pressed={liked} onClick={() => toggle(person[0])}>{liked ? "Remove save" : "Save profile"}</Button>
          </div>
        </article>
      ) : <p>No saved profiles yet. Browse Everyone to find a favourite.</p>}
      {temporary && <p role="status">Browser storage unavailable. Changes will only last while this panel is open.</p>}
    </section>
  );
}
