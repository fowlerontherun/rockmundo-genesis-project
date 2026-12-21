import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { useState, useEffect, useRef } from "react";
import { useTwaaterConversation } from "@/hooks/useTwaaterMessages";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Send } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface TwaaterConversationProps {
  conversationId: string;
  accountId: string;
}

export const TwaaterConversation = ({ conversationId, accountId }: TwaaterConversationProps) => {
  const { messages, isLoading, isError, refetch, sendMessageAsync, isSending } = useTwaaterConversation(conversationId, accountId);
  const [body, setBody] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    const draft = body.trim();
    if (!draft || isSending || (uiV2Class && isError)) return;

    try {
      await sendMessageAsync({ body: draft });
      setBody("");
    } catch {
      // The mutation shows the error. Keep the draft so the player can retry.
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className={uiV2Class ? "flex min-w-0 min-h-[360px] h-[min(620px,70dvh)] flex-col rounded-lg border bg-card" : "flex flex-col h-[calc(100vh-120px)]"}>
      <div className={uiV2Class ? "min-h-0 flex-1 overflow-y-auto p-2 space-y-2" : "flex-1 overflow-y-auto p-4 space-y-4"}>
        {uiV2Class && isError && <div role="alert" className="rounded border p-3 text-sm">Message history is unavailable. <Button variant="outline" size="sm" onClick={() => void refetch?.()}>Retry</Button></div>}
        {uiV2Class && !isError && messages?.length === 0 && <p className="p-2 text-sm text-muted-foreground">No messages in this conversation yet.</p>}
        {messages?.map((message: any) => {
          const isOwn = message.sender_id === accountId;
          return (
            <div
              key={message.id}
              className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}
            >
              <div className={`max-w-[70%] ${isOwn ? 'bg-primary text-primary-foreground' : 'bg-muted'} rounded-lg p-3`}>
                {!isOwn && (
                  <p className="text-xs font-semibold mb-1">
                    {message.sender.display_name}
                  </p>
                )}
                <p className="text-sm whitespace-pre-wrap break-words">{message.body}</p>
                <p className={`text-xs mt-1 ${isOwn ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                  {formatDistanceToNow(new Date(message.created_at), { addSuffix: true })}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t p-4">
        <div className="flex gap-2">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-label="Message" placeholder="Type a message..."
            className="resize-none"
            rows={2}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
          />
          <Button
            onClick={handleSend}
            disabled={isSending || !body.trim() || Boolean(uiV2Class && isError)}
            size="icon"
            aria-label="Send message"
            className="h-auto"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};