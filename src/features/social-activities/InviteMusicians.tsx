import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CharacterPortrait } from "@/components/game-art/GameArtwork";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { searchPublicProfiles } from "@/services/publicProfileSearch";

export function InviteMusicians({ profileId, ids, onChange, limit }: {
  profileId: string;
  ids: string[];
  onChange: (ids: string[]) => void;
  limit: number;
}) {
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const results = useQuery({
    queryKey: ["social-invite-search", profileId, term],
    queryFn: () => searchPublicProfiles(term, profileId, 8),
    enabled: term.length >= 2,
    staleTime: 30_000,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const matches = results.data?.filter(player => player.id !== profileId && !ids.includes(player.id));
  return (
    <section className="space-y-2">
      <form className="space-y-2" onSubmit={event => {
        event.preventDefault();
        if (input.trim().length >= 2) setTerm(input.trim());
      }}>
        <Label htmlFor="musician">Invite musicians ({ids.length}/{limit})</Label>
        <div className="flex gap-2">
          <Input id="musician" className="min-w-0" placeholder="Name or username" value={input}
            maxLength={80} onChange={event => { setInput(event.target.value); setTerm(""); }} />
          <Button type="submit" variant="outline" disabled={input.trim().length < 2 || ids.length >= limit}>Search</Button>
        </div>
      </form>
      {term && ids.length < limit && (
        results.isLoading ? <p role="status">Finding musicians…</p> :
        results.isError ? <div role="alert">Search unavailable. <Button variant="outline" onClick={() => results.refetch()}>Retry</Button></div> :
        !matches?.length ? <p role="status">No other musicians found.</p> :
        matches.map(player => (
          <div key={player.id} className="flex items-center gap-2">
            <CharacterPortrait id={player.id} src={player.avatar_url} className="h-9 w-9 shrink-0" />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{player.display_name} @{player.username}</span>
            <Button size="sm" variant="secondary" aria-label={`Add @${player.username}`} onClick={() => {
              setNames(current => ({ ...current, [player.id]: "@" + player.username }));
              onChange([...ids, player.id]);
              setInput("");
              setTerm("");
            }}>Add</Button>
          </div>
        ))
      )}
      {ids.map(id => (
        <div key={id} className="flex items-center justify-between gap-2 rounded-md border p-2">
          <span className="min-w-0 text-sm [overflow-wrap:anywhere]">{names[id] ?? id}</span>
          <Button size="sm" variant="ghost" aria-label={`Remove ${names[id] ?? id}`}
            onClick={() => onChange(ids.filter(value => value !== id))}>Remove</Button>
        </div>
      ))}
    </section>
  );
}
