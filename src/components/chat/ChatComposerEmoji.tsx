import { useRef, useState, type RefObject } from "react";
import { Smile } from "lucide-react";
import { CHAT_COMPOSER_EMOJI, insertChatEmoji } from "./chatComposerEmoji";

export function ChatComposerEmoji({ draft, onChange, inputRef, limit, disabled }: {
  draft: string; onChange: (value: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>; limit: number; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const choose = (emoji: string) => {
    const input = inputRef.current;
    const result = insertChatEmoji(draft, emoji, input?.selectionStart ?? draft.length, input?.selectionEnd ?? draft.length, limit);
    if (!result) { setNotice("Not enough space for this emoji."); return; }
    setNotice("");
    onChange(result.value);
    setOpen(false);
    // Restore focus and selection after the controlled textarea updates.
    requestAnimationFrame(() => {
      if (inputRef.current !== input || !input) return;
      input.focus();
      input.setSelectionRange(result.caret, result.caret);
    });
  };
  return <div className="min-w-0" onKeyDown={event => {
    if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
  }}>
    <button ref={trigger} type="button" disabled={disabled} aria-expanded={open && !disabled} aria-label="Choose message emoji" title="Insert emoji" onClick={() => {setOpen(v => !v);setNotice("");}} className="inline-flex min-h-9 items-center gap-1 rounded px-2 text-xs text-muted-foreground hover:bg-muted focus-visible:ring-2 disabled:opacity-50">
      <Smile className="h-4 w-4" aria-hidden="true" /> Emoji
    </button>
    {open && !disabled && <div role="group" aria-label="Message emojis" className="mb-1 max-h-28 overflow-y-auto rounded border border-border bg-background p-1">
      <div className="flex flex-wrap gap-1">{CHAT_COMPOSER_EMOJI.map(([emoji,label]) => <button key={label} type="button" aria-label={label} title={label} onClick={() => choose(emoji)} className="h-9 w-9 rounded text-lg hover:bg-muted focus-visible:ring-2">{emoji}</button>)}</div>
      {notice && <p role="status" className="px-1 text-xs text-muted-foreground">{notice}</p>}
    </div>}
  </div>;
}
