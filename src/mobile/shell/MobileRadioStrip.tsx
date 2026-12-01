import { useState } from "react";
import { ChevronRight, Pause, Play, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RMRadioPlayer, useRadio } from "@/components/radio/RMRadioPlayer";
import { useTranslation } from "@/hooks/useTranslation";

/** The existing global radio owns the audio. This strip never creates another player or autoplays. */
export function MobileRadioStrip() {
  const { t } = useTranslation();
  const radio = useRadio();
  const [requested, setRequested] = useState(false);
  const [open, setOpen] = useState(false);
  const { currentItem, isPlaying } = radio.state;
  const title = currentItem?.type === "host-segment" ? "Blondie"
    : currentItem?.type === "content" ? currentItem.content?.title
    : currentItem?.song?.title;
  const subtitle = currentItem?.type === "host-segment" ? t("playerControls.radioHost")
    : currentItem?.type === "content" ? t("playerControls.radioBreak")
    : currentItem?.song?.band_name;

  const openPlayer = () => {
    setRequested(true);
    setOpen(true);
  };

  return (
    <div className="flex min-w-0 shrink-0 items-center gap-1 border-b border-border bg-muted/20 px-2 py-1">
      <Button type="button" variant="ghost" onClick={openPlayer}
        aria-label={t("playerControls.radioOpen")}
        className="min-h-11 h-auto min-w-0 flex-1 justify-start gap-2 px-2 text-left">
        <Radio aria-hidden="true" className={`h-5 w-5 shrink-0 text-primary ${isPlaying ? "motion-safe:animate-pulse" : ""}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-semibold">{currentItem ? title || t("playerControls.radioUnknown") : "RM Radio"}</span>
          <span className="block truncate text-[11px] text-muted-foreground">
            {currentItem ? subtitle || "RM Radio" : t("playerControls.radioHint")}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Button>
      {currentItem && (
        <Button type="button" variant="outline" size="icon" className="h-11 w-11 shrink-0"
          aria-label={t(isPlaying ? "playerControls.radioPause" : "playerControls.radioPlay")}
          onClick={() => radio.togglePlay()}>
          {isPlaying ? <Pause aria-hidden="true" className="h-5 w-5" /> : <Play aria-hidden="true" className="h-5 w-5" />}
        </Button>
      )}
      {/* Fetch the radio catalogue only after the player chooses to open it.
          Keep the dialog mounted after that to preserve its shared inventory refresh. */}
      {requested && <RMRadioPlayer open={open} onOpenChange={setOpen} />}
    </div>
  );
}
