import { useState } from "react";
import { ArrowLeft, Copy, Share2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ROCKMUNDO_PUBLIC_ORIGIN, copyText, nativeShare } from "@/features/shareable-moments/share";
import { MobilePageShell, MobileSectionCard, MobileSectionHeader } from "../components/MobilePrimitives";

/** Lightweight sharing only; editing Share Studio artworks stays desktop-only. */
export default function MobileShare() {
  const navigate = useNavigate();
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const result = await nativeShare({
        title: "RockMundo — Music Career Game",
        text: "Build a music career with me on RockMundo!",
        url: ROCKMUNDO_PUBLIC_ORIGIN,
      });
      if (result === "unsupported") toast.info("Sharing isn't supported here. Use Copy link instead.");
      else if (result === "shared") toast.success("Thanks for sharing RockMundo!");
    } catch {
      toast.error("Couldn't open sharing. Try copying the link.");
    } finally {
      setSharing(false);
    }
  };

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to schedule" onClick={() => navigate("/mobile")}>
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <MobileSectionHeader eyebrow="Mobile Companion" title="Share RockMundo" description="Invite your friends to join the music world." />
    </div>
    <MobileSectionCard title="Bring a friend on tour" subtitle="Share a link to RockMundo. Full music-career gameplay stays on desktop.">
      <div className="space-y-3">
        <p className="break-all rounded-xl bg-muted p-3 text-sm">{ROCKMUNDO_PUBLIC_ORIGIN}</p>
        <Button className="min-h-11 w-full" onClick={() => void share()} disabled={sharing}>
          <Share2 className="mr-2 h-4 w-4" />{sharing ? "Opening sharing…" : "Share RockMundo"}
        </Button>
        <Button variant="outline" className="min-h-11 w-full" onClick={async () => {
          if (await copyText(ROCKMUNDO_PUBLIC_ORIGIN)) toast.success("Link copied");
          else toast.error("Copy isn't available. You can select the link above.");
        }}>
          <Copy className="mr-2 h-4 w-4" />Copy link
        </Button>
      </div>
    </MobileSectionCard>
  </MobilePageShell>;
}
