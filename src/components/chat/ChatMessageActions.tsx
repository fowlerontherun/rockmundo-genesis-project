import { useId, type ReactNode } from "react";
import { Copy, MoreHorizontal, Reply } from "lucide-react";
import { toast } from "sonner";

export function ChatMessageActions({ sender, body, open, onToggle, onReply, children }: {
  sender: string; body: string; open: boolean; onToggle: () => void; onReply?: () => void; children?: ReactNode;
}) {
  const id = useId();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      toast.success("Message copied");
    } catch { toast.error("Could not copy the message. Select its text to copy manually."); }
  };
  return <div className="min-w-0">
    <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`More actions for ${sender}'s message`} title="Message actions" onClick={onToggle} className="inline-flex h-7 w-8 items-center justify-center rounded text-current opacity-75 hover:bg-muted/30 hover:opacity-100 focus-visible:ring-2">
      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
    </button>
    {open && <div id={id} role="group" aria-label="Message actions" className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-background p-1 text-foreground">
      {onReply && <button type="button" onClick={onReply} className="flex min-h-8 items-center gap-1 rounded px-2 text-xs hover:bg-muted focus-visible:ring-2"><Reply className="h-3.5 w-3.5" aria-hidden="true"/>Reply</button>}
      <button type="button" onClick={() => void copy()} className="flex min-h-8 items-center gap-1 rounded px-2 text-xs hover:bg-muted focus-visible:ring-2"><Copy className="h-3.5 w-3.5" aria-hidden="true"/>Copy text</button>
      {children}
    </div>}
  </div>;
}
