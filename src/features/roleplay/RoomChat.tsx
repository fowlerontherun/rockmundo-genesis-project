import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Flag, MoreHorizontal, Send, ShieldOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { blockPlayer } from "@/services/socialSafety";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { friendlyRoleplayError, INTERACTIONS, parseChatInput, type RoomMessageKind } from "./roleplay";

type Row = { id: string; profile_id: string; kind: RoomMessageKind; body: string; created_at: string;
  author: { display_name: string | null; username: string | null } | null };

const nameOf = (r: Row) => r.author?.display_name || r.author?.username || "Someone";

type RoomChatProps = { roomKey: string; title: string; subtitle?: string; readOnly?: boolean; embedded?: boolean; textOnly?: boolean };

export function RoomChat(props: RoomChatProps) {
  const { profileId, userId } = useActiveProfile();
  return <ScopedRoomChat key={JSON.stringify([userId, profileId, props.roomKey])} {...props} />;
}

function ScopedRoomChat({ roomKey, title, subtitle, readOnly = false, embedded = false, textOnly = false }: RoomChatProps) {
  const { profileId, userId } = useActiveProfile();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"say" | "me" | "ooc">("say");
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const sendInFlight = useRef(false);
  const [showLatest, setShowLatest] = useState(false);
  const key = ["social-room", profileId, roomKey, userId];
  const access = useQuery({
    queryKey: ["social-room-access", userId, profileId, roomKey],
    enabled: !!profileId && !!userId,
    refetchInterval: 10000,
    refetchIntervalInBackground: false,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("social_active_room_access", { p_room: roomKey });
      if (error) throw error;
      return data === true;
    },
  });
  const canAccess = !access.isError && access.data === true;
  useEffect(() => { setText(""); setMode("say"); setSending(false); }, [profileId, roomKey]);

  const { data: rows = [], isError, isLoading, refetch } = useQuery({
    queryKey: key,
    enabled: Boolean(profileId && canAccess),
    refetchIntervalInBackground: false,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("social_room_messages")
        .select("id,profile_id,kind,body,created_at,author:profiles!social_room_messages_profile_id_fkey(display_name,username)")
        .eq("room_key", roomKey).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return ((data ?? []) as Row[]).reverse();
    },
  });

  useEffect(() => {
    if (!profileId || !canAccess) return;
    const ch = supabase.channel(`room-${roomKey}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "social_room_messages", filter: `room_key=eq.${roomKey}` },
        () => void qc.invalidateQueries({ queryKey: key }))
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomKey, profileId, qc, canAccess]);

  useEffect(() => {
    following.current = true;
    setShowLatest(false);
  }, [roomKey, profileId]);
  useEffect(() => {
    if (following.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight;
    else if (rows.length) setShowLatest(true);
  }, [rows[rows.length - 1]?.id, canAccess]);

  const send = async () => {
    const parsed = parseChatInput(text, mode);
    if (!parsed || !profileId || sending || sendInFlight.current || readOnly || isError || !canAccess) return;
    sendInFlight.current = true;
    setSending(true);
    try {
      const { error } = await (supabase as any).rpc("post_social_room_message", { p_profile: profileId, p_room: roomKey, p_kind: parsed.kind, p_body: parsed.body });
      if (error) { void access.refetch(); return toast.error(friendlyRoleplayError(error.message)); }
      setText("");
      following.current = true;
      setShowLatest(false);
      void qc.invalidateQueries({ queryKey: key });
    } catch { toast.error("Message could not be confirmed. Your draft has been kept."); }
    finally { sendInFlight.current = false; setSending(false); }
  };

  const interact = async (target: string, kind: string) => {
    if (!profileId || readOnly || textOnly || !canAccess) return;
    const { data, error } = await (supabase as any).rpc("perform_social_interaction", { p_actor: profileId, p_target: target, p_kind: kind, p_room: roomKey });
    if (error) return toast.error(friendlyRoleplayError(error.message));
    toast.success(data?.xp ? `${data.line} (+${data.xp} XP)` : data?.line ?? "Done");
    void qc.invalidateQueries({ queryKey: key });
  };
  const report = async (row: Row) => {
    const reason = window.prompt("Why are you reporting this message?");
    if (reason === null) return;
    const { error } = await (supabase as any).rpc("report_social_room_message", { p_profile: profileId, p_message: row.id, p_reason: reason });
    if (error) toast.error("Couldn't send the report."); else toast.success("Reported to moderators.");
  };
  const block = async (row: Row) => {
    if (!window.confirm(`Block ${nameOf(row)}? You won't see their messages.`)) return;
    try { await blockPlayer(row.profile_id); toast.success("Player blocked."); void qc.invalidateQueries({ queryKey: key }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't block."); }
  };

  return (
    <Card className={embedded ? "flex min-h-0 flex-1 flex-col overflow-hidden rounded-none border-0 shadow-none" : undefined}>
      <CardHeader className="p-3 pb-1">
        <CardTitle className="text-sm">{title}</CardTitle>
        {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
      </CardHeader>
      <CardContent className={cn("space-y-2 p-3 pt-0", embedded && "flex min-h-0 flex-1 flex-col")}>
        {!canAccess ? <div className="p-2 text-xs text-muted-foreground" role="status">{access.isLoading ? "Checking room access…" : access.isError ? "Room access could not be checked." : "You are not currently in this room."}{!access.isLoading && <Button size="sm" variant="outline" onClick={() => void access.refetch()}>Retry</Button>}</div> : <>
        <div ref={viewport} className={cn("space-y-1 overflow-y-auto rounded border bg-muted/20 p-2 text-xs", embedded ? "min-h-0 flex-1" : "h-80")} aria-live="polite" onScroll={e => { const el = e.currentTarget; following.current = el.scrollHeight - el.clientHeight - el.scrollTop < 80; if (following.current) setShowLatest(false); }}>
          {isError && <p className="text-destructive">You can't see this room right now. <Button size="sm" variant="outline" onClick={() => void refetch()}>Retry</Button></p>}
          {isLoading && <p className="text-muted-foreground">Loading messages…</p>}
          {!isLoading && !isError && rows.length === 0 && <p className="text-muted-foreground">It's quiet in here. Say something, or try <code>/me</code> to act.</p>}
          {(!isError ? rows : []).map((r) => (
            <div key={r.id} className="group flex items-start gap-1">
              <p className={cn("flex-1 leading-snug",
                r.kind === "me" && "italic text-primary",
                r.kind === "ooc" && "text-muted-foreground",
                r.kind === "system" && "text-center text-[11px] font-medium text-accent-foreground")}>
                {r.kind === "say" && <><strong>{nameOf(r)}:</strong> {r.body}</>}
                {r.kind === "me" && <>* {nameOf(r)} {r.body}</>}
                {r.kind === "ooc" && <>(( {nameOf(r)}: {r.body} ))</>}
                {r.kind === "system" && <>— {r.body} —</>}
              </p>
              {r.profile_id !== profileId && r.kind !== "system" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" className="h-6 w-6 opacity-60 hover:opacity-100" aria-label={`Actions for ${nameOf(r)}`}><MoreHorizontal className="h-3.5 w-3.5" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel className="text-xs">{nameOf(r)}</DropdownMenuLabel>
                    {!readOnly && !textOnly && INTERACTIONS.map((i) => <DropdownMenuItem key={i.kind} className="text-xs" onClick={() => void interact(r.profile_id, i.kind)}>{i.emoji} {i.label}</DropdownMenuItem>)}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-xs" onClick={() => void report(r)}><Flag className="mr-1 h-3 w-3" />Report message</DropdownMenuItem>
                    <DropdownMenuItem className="text-xs text-destructive" onClick={() => void block(r)}><ShieldOff className="mr-1 h-3 w-3" />Block player</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          ))}
          <div ref={bottom} />
        </div>
        {showLatest && <Button size="sm" variant="outline" onClick={() => { following.current = true; setShowLatest(false); if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight; }}>Jump to latest</Button>}
        {readOnly ? <p className="text-xs text-muted-foreground">This scene has ended.</p> : <div className="flex flex-wrap gap-1">
          {(["say", "me", "ooc"] as const).map((m) => (
            <Button key={m} size="sm" variant={mode === m ? "default" : "outline"} className="h-8 px-2 text-[11px]" onClick={() => setMode(m)}>
              {m === "say" ? "Say" : m === "me" ? "Action" : "OOC"}
            </Button>
          ))}
          <Input disabled={sending || isError} className="h-8 min-w-24 flex-1 text-xs" maxLength={500} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) void send(); }}
            placeholder={mode === "me" ? "e.g. tunes up his guitar" : mode === "ooc" ? "Out of character…" : "Say something in character…"} />
          <Button size="sm" className="h-8" disabled={sending || isError || !text.trim() || !profileId} onClick={() => void send()} aria-label="Send"><Send className="h-3.5 w-3.5" /></Button>
        </div>}
        </>}
      </CardContent>
    </Card>
  );
}
