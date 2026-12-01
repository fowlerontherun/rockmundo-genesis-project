import { Snowflake, TreePine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isChristmasSeason } from "./christmas";
import { useChristmasDecorations } from "./useChristmasDecorations";

/**
 * Compact header control for the festive cosmetics. It lives in the shell's
 * top bar so it never floats over chat, the bottom menu or other controls.
 */
export function FestiveToggle({ className = "" }: { className?: string }) {
  const { off, toggle } = useChristmasDecorations();

  if (!isChristmasSeason()) return null;

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-pressed={!off}
      aria-label={off ? "Turn festive decorations on" : "Turn festive decorations off"}
      title={off ? "Festive decorations are off — turn on" : "Festive decorations are on — turn off"}
      className={`shrink-0 ${className}`}
    >
      {off ? (
        <TreePine className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Snowflake className="h-4 w-4" aria-hidden="true" />
      )}
    </Button>
  );
}

export default FestiveToggle;
