import { useState } from "react";

export type Participant = { profile_id: string | null; displayName: string };
export function mentionToken(player: Participant) {
  return `@[${player.displayName.replace(/[\\[\\]\\r\\n]/g, " ")}](${player.profile_id})`;
}

export function ChatMentionSuggestions({ draft, messages, profileId, onChange }: {
  draft: string; messages: Participant[]; profileId?: string | null; onChange: (value: string) => void;
}) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const match = /(?:^|\s)@([^\s@]*)$/.exec(draft);
  if (!match || dismissed === draft) return null;
  const query = match[1].toLocaleLowerCase();
  const unique = new Map<string, Participant>();
  for (const player of messages) {
    if (player.profile_id && player.profile_id !== profileId) unique.set(player.profile_id, player);
  }
  const choices = Array.from(unique.values()).filter(p => p.displayName.toLocaleLowerCase().startsWith(query)).slice(0, 6);
  if (!choices.length) return null;
  return <div className="flex flex-wrap items-center gap-1 border-t px-3 py-2" role="group" aria-label="Mention a recent participant">
    {choices.map(p => <button key={p.profile_id} type="button" className="rounded-md border px-2 py-1 text-xs hover:bg-muted" onClick={() => {
      const next = draft.slice(0, draft.length - match[1].length - 1) + mentionToken(p) + " ";
      if (next.length <= 500) onChange(next);
      setDismissed(next);
    }}>@{p.displayName}</button>)}
    <button type="button" className="px-2 py-1 text-xs text-muted-foreground" onClick={() => setDismissed(draft)}>Dismiss</button>
  </div>;
}

export function displayChatMentions(text: string): string {
  return text.replace(/@\[([^\]\r\n]+)\]\(([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\)/gi, "@$1");
}
