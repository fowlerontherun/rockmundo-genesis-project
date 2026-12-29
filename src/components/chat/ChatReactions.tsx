import { chatErrorMessage } from "@/components/chat/chatErrorMessage";
import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { SmilePlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const EMOJIS = ["🔥", "🤘", "👏", "❤️", "🎸", "😂"] as const;
type Reaction = { message_id: string; profile_id: string; emoji: string };

export function useChatReactions(messages: { id: string }[], profileId: string | null | undefined, tableName: "global_chat_reactions" | "direct_message_reactions" = "global_chat_reactions", groupConversationId?: string | null) {
  const key = Array.from(new Set(messages.map(m => m.id))).sort().join(",");
  const ids = useMemo(() => key ? key.split(",") : [], [key]);
  const [snapshot, setSnapshot] = useState<{ key: string; rows: Reaction[] }>({ key: "", rows: [] });
  const [busy, setBusy] = useState<string | null>(null);
  const pending = useRef(false);
  const request = useRef(0);
  const scope = JSON.stringify([profileId, key, tableName, groupConversationId]);
  const refresh = useCallback(async () => {
    const version = ++request.current;
    if (!profileId || !ids.length) { setSnapshot({ key: scope, rows: [] }); return; }
    const rows: Reaction[] = [];
    if (groupConversationId) {
      for (let offset = 0; offset < ids.length; offset += 100) {
        const {data,error} = await (supabase as any).rpc("chat_group_reactions",{p_conversation:groupConversationId,p_messages:ids.slice(offset,offset+100)});
        if(version!==request.current)return;
        if(error){setSnapshot({key:scope,rows:[]});return;}
        rows.push(...(data??[]));
      }
      if(version===request.current)setSnapshot({key:scope,rows});
      return;
    }
    // Bound URL length even when a player has paged through a long history.
    for (let batch = 0; batch < ids.length; batch += 40) {
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await (supabase as any).from(tableName)
          .select("message_id, profile_id, emoji").in("message_id", ids.slice(batch, batch + 40))
          .order("message_id").order("profile_id").order("emoji").range(offset, offset + 499);
        if (version !== request.current) return;
        if (error) { setSnapshot({key:scope,rows:[]}); return; }
        rows.push(...(data ?? []));
        if (!data || data.length < 500) break;
      }
    }
    if (version === request.current) setSnapshot({ key: scope, rows });
  }, [ids, profileId, scope, tableName, groupConversationId]);
  useEffect(() => {
    void refresh();
    if (!ids.length || !profileId) return;
    const onVisible = () => { if (document.visibilityState === "visible" && !pending.current) void refresh(); };
    const timer = window.setInterval(onVisible, 15000);
    document.addEventListener("visibilitychange", onVisible);
    return () => { request.current++; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [refresh, ids.length, profileId, tableName]);
  const rows = useMemo(() => snapshot.key === scope ? snapshot.rows : [], [snapshot, scope]);
  const rowsByMessage = useMemo(() => {
    const index = new Map<string, Reaction[]>();
    for (const row of rows) { const bucket = index.get(row.message_id); if (bucket) bucket.push(row); else index.set(row.message_id, [row]); }
    return index;
  }, [rows]);
  const toggle = async (messageId: string, emoji: string) => {
    if (!profileId || pending.current || !ids.includes(messageId)) return;
    pending.current = true;
    setBusy(messageId);
    try {
      const mine = rows.some(r => r.message_id === messageId && r.profile_id === profileId && r.emoji === emoji);
      if(groupConversationId){
        const {data,error}=await (supabase as any).rpc("chat_set_group_reaction",{p_conversation:groupConversationId,p_message:messageId,p_emoji:emoji,p_enabled:!mine});
        if(error)throw error;
        if(!data)throw new Error("Reaction unavailable");
        await refresh();return;
      }
      const table = (supabase as any).from(tableName);
      const { error } = mine
        ? await table.delete().eq("message_id", messageId).eq("profile_id", profileId).eq("emoji", emoji)
        : await table.insert({ message_id: messageId, profile_id: profileId, emoji });
      if (error) throw error;
      await refresh();
    } catch (error) { toast.error(chatErrorMessage(error, "Could not update reaction. Try again.")); }
    finally { pending.current = false; setBusy(null); }
  };
  return { rows, rowsByMessage, busy, toggle, profileId };
}

export function ChatReactions({ messageId, state }: { messageId: string; state: ReturnType<typeof useChatReactions> }) {
  const [expanded, setExpanded] = useState(false);
  if (!state.profileId) return null;
  const rows = state.rowsByMessage.get(messageId) ?? [];
  return <div className="flex flex-wrap items-center gap-1">
    {EMOJIS.filter(emoji => expanded || rows.some(r => r.emoji === emoji)).map(emoji => {
      const count = rows.filter(r => r.emoji === emoji).length;
      const mine = rows.some(r => r.emoji === emoji && r.profile_id === state.profileId);
      return <button key={emoji} type="button" aria-label={`${emoji} reaction, ${count} total`} aria-pressed={mine}
        disabled={state.busy !== null} onClick={() => void state.toggle(messageId, emoji)}
        className={cn("inline-flex min-h-7 items-center gap-1 rounded-full border px-2 text-[11px] tabular-nums hover:bg-muted focus-visible:ring-2", mine ? "border-primary bg-primary/10 text-primary" : "border-border bg-background/50")}>
        {emoji}{count > 0 ? ` ${count}` : ""}
      </button>;
    })}
    <button type="button" aria-label="Choose reaction" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}
      className="inline-flex h-7 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted focus-visible:ring-2"><SmilePlus className="h-4 w-4" /></button>
  </div>;
}
