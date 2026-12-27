import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CHAT_HEIGHT, CHAT_WIDTH, DEFAULT_CHAT_APPEARANCE,
  chatAppearanceKey, normalizeChatAppearance, readChatAppearance, writeChatAppearance,
  type ChatAppearance,
} from "@/components/chat/chatAppearance";

function browserStorage() {
  try { return window.localStorage; } catch { return undefined; }
}

export function useChatAppearance(userId: string | null, profileId: string | null) {
  const key = userId && profileId ? chatAppearanceKey(userId, profileId) : null;
  const stored = useMemo(() => readChatAppearance(browserStorage(), key), [key]);
  const [snapshot, setSnapshot] = useState<{ key: string | null; value: ChatAppearance } | null>(null);
  const appearance = snapshot?.key === key ? snapshot.value : stored;
  const updateAppearance = (patch: Partial<ChatAppearance>) => {
    const value = normalizeChatAppearance({ ...appearance, ...patch });
    setSnapshot({ key, value });
    writeChatAppearance(browserStorage(), key, value);
  };
  return { appearance, updateAppearance };
}

const fieldClass = "w-full rounded border border-fm-border bg-fm-panel p-2 text-sm text-fm-fg";
const labelClass = "flex flex-col gap-1 text-xs text-fm-fg";

export function ChatAppearanceSettings({ value, onChange }: {
  value: ChatAppearance;
  onChange: (patch: Partial<ChatAppearance>) => void;
}) {
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-fm-fg">Chat appearance</h3>
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange(DEFAULT_CHAT_APPEARANCE)}>Reset appearance</Button>
    </div>
    <p className="text-xs text-fm-fg-muted">Saved for this character on this device. Sizes adapt to your screen.</p>
    <div className="flex flex-wrap gap-2" aria-label="Chat size presets" role="group">
      <Button type="button" variant="outline" size="sm" onClick={() => onChange({ width: 340, height: 340, density: "compact" })}>Mini</Button>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange({ width: 460, height: 480, density: "comfortable" })}>Standard</Button>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange({ width: 760, height: 680, density: "comfortable" })}>Social</Button>
    </div>
    <label className={labelClass}>Window width · {value.width}px
      <input type="range" {...CHAT_WIDTH} value={value.width} onChange={e => onChange({ width: Number(e.target.value) })} className="w-full accent-current" />
    </label>
    <label className={labelClass}>Window height · {value.height}px
      <input type="range" {...CHAT_HEIGHT} value={value.height} onChange={e => onChange({ height: Number(e.target.value) })} className="w-full accent-current" />
    </label>
    <div className="grid grid-cols-2 gap-2">
      <label className={labelClass}>Message density
        <select className={fieldClass} value={value.density} onChange={e => onChange({ density: e.target.value === "compact" ? "compact" : "comfortable" })}>
          <option value="comfortable">Comfortable</option><option value="compact">Compact</option>
        </select>
      </label>
      <label className={labelClass}>Message text size
        <select className={fieldClass} value={value.fontSize} onChange={e => onChange({ fontSize: e.target.value as ChatAppearance["fontSize"] })}>
          <option value="small">Small</option><option value="normal">Normal</option><option value="large">Large</option>
        </select>
      </label>
    </div>
    <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
      {([
        ["avatars", "Show player avatars"],
        ["timestamps", "Show message times"],
        ["channelColors", "Colour channel icons"],
        ["translucent", "Translucent chat background"],
      ] as const).map(([key, label]) => <label key={key} className="flex min-h-8 items-center gap-2 text-xs text-fm-fg">
        <input type="checkbox" checked={value[key]} onChange={e => onChange({ [key]: e.target.checked })} className="h-4 w-4 shrink-0" />
        {label}
      </label>)}
    </div>
  </div>;
}
