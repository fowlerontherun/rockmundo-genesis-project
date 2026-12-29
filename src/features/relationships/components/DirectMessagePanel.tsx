import { useEffect, useRef, useState } from "react";
import { resolveDirectMessagePeer } from "./resolveDirectMessagePeer";
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { useDirectMessages } from "@/hooks/useDirectMessages";
import { Loader2, SendHorizontal } from "lucide-react";
import { format } from "date-fns";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { ReportSocialTargetDialog } from "@/features/social-safety/components/ReportSocialTargetDialog";

interface DirectMessagePanelProps {
  channel: string;
  currentUserId: string;
  otherDisplayName: string;
}

export function DirectMessagePanel(props: DirectMessagePanelProps) {
  const { userId, profileId } = useActiveProfile();
  const otherProfileId = resolveDirectMessagePeer(props.channel, profileId, !!userId && userId === props.currentUserId);
  if (!profileId || !otherProfileId) {
    return <p role="alert" className="text-sm text-muted-foreground">This conversation is not available for the active character. Reopen it to continue.</p>;
  }
  return <ScopedDirectMessagePanel key={JSON.stringify([userId, profileId, props.channel])} profileId={profileId} otherProfileId={otherProfileId} otherDisplayName={props.otherDisplayName} />;
}

function ScopedDirectMessagePanel({ profileId, otherProfileId, otherDisplayName }: { profileId: string; otherProfileId: string; otherDisplayName: string }) {
  const { toast } = useToast();
  const { messages, isLoading: loading, sendMessage, markRead, hasOlderMessages, loadOlderMessages, isLoadingOlderMessages, isError, retry, error } = useDirectMessages(profileId, otherProfileId);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const sendInFlight = useRef(false);
  const mounted = useRef(false);
  const [awaitingSend, setAwaitingSend] = useState(false);
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    mounted.current = true;
    const refresh = () => setOnline(navigator.onLine !== false);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      mounted.current = false;
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages[messages.length - 1]?.id]);

  useEffect(() => {
    if (messages.length) markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  const handleSend = async () => {
    if (!draft.trim() || sendInFlight.current || sendMessage.isPending || loading || !online || !otherProfileId) return;
    const body = draft;
    sendInFlight.current = true;
    setAwaitingSend(true);
    try {
      await sendMessage.mutateAsync(body);
      if (mounted.current) setDraft(current => current === body ? "" : current);
    } catch (error: unknown) {
      if (mounted.current) toast({
        title: "Unable to send message",
        description: error instanceof Error ? error.message : "Something went wrong while sending your DM.",
        variant: "destructive",
      });
    } finally {
      sendInFlight.current = false;
      if (mounted.current) setAwaitingSend(false);
    }
  };

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle>Direct Messages</CardTitle>
        <CardDescription>Private chat with {otherDisplayName}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 overflow-hidden">
        {isError && <div role="alert" className="mb-2 text-xs text-destructive">{error instanceof Error ? error.message : "Could not load this conversation."} <Button size="sm" variant="outline" onClick={() => void retry()}>Retry</Button></div>}
        <ScrollArea className="h-[320px]" ref={scrollRef}>
          <div className="space-y-3 pr-4">
            {hasOlderMessages && (
              <div className="flex justify-center">
                <Button variant="outline" size="sm" disabled={isLoadingOlderMessages}
                  onClick={() => void loadOlderMessages()}>
                  {isLoadingOlderMessages ? "Loading earlier messages…" : "Load older messages"}
                </Button>
              </div>
            )}
            {loading ? (
              <div className="flex h-32 items-center justify-center text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading conversation...
              </div>
            ) : isError ? null : messages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No messages yet. Say hello and start planning your next collaboration!
              </p>
            ) : (
              messages.map((message) => {
                const isSelf = message.sender_profile_id === profileId;
                return (
                  <div key={message.id} className={`flex ${isSelf ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[75%] rounded-lg border p-3 text-sm shadow-sm ${
                        isSelf ? "bg-primary text-primary-foreground" : "bg-muted"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{message.body}</p>
                      {!isSelf && otherProfileId && <ReportSocialTargetDialog reportedProfileId={otherProfileId} targetType="direct_message" targetId={message.id} context={{ surface: "player_direct_message_panel" }} triggerLabel="Report message" />}
                      <p className="mt-1 text-right text-xs opacity-70">
                        {message.created_at ? format(new Date(message.created_at), "MMM d, HH:mm") : "Just now"}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>
      </CardContent>
      <CardFooter className="flex flex-col gap-2">
        {!online && <p role="status" className="text-xs text-muted-foreground">Offline · your draft is kept until you reconnect.</p>}
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Message ${otherDisplayName}`}
          aria-label={`Message ${otherDisplayName}`}
          maxLength={2000}
          disabled={awaitingSend || sendMessage.isPending}
          className="min-h-[80px]"
        />
        <div className="flex w-full justify-end">
          <Button onClick={() => void handleSend()} disabled={awaitingSend || sendMessage.isPending || loading || !online || !draft.trim() || !otherProfileId}>
            {sendMessage.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <SendHorizontal className="mr-1 h-4 w-4" /> Send
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}

