import { isChristmasSeason } from "./christmas";
import { useChristmasDecorations } from "./useChristmasDecorations";

const FLAKES = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: (i * 1.7) % 12,
  duration: 9 + ((i * 5) % 9),
  size: 6 + ((i * 3) % 8),
}));
const BULBS = ["hsl(0 80% 55%)", "hsl(140 65% 40%)", "hsl(45 95% 55%)", "hsl(210 85% 60%)"];

/**
 * Light snowfall and a string of fairy lights. Purely cosmetic and click
 * through: the on/off control itself lives in the shell's top bar
 * (see FestiveToggle) so it never covers chat or the bottom menu.
 */
export function ChristmasDecorations() {
  const { off } = useChristmasDecorations();

  if (!isChristmasSeason() || off) return null;

  return (
    <div
      aria-hidden
      data-testid="festive-overlay"
      className="pointer-events-none fixed inset-0 z-[55] overflow-hidden motion-reduce:hidden"
    >
      <div className="absolute inset-x-0 top-0 flex justify-around">
        {Array.from({ length: 24 }, (_, i) => (
          <span
            key={i}
            className="xmas-bulb mt-0.5 h-2 w-1.5 rounded-full"
            style={{ background: BULBS[i % 4], animationDelay: `${(i % 4) * 0.4}s` }}
          />
        ))}
      </div>
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="xmas-flake absolute -top-4 text-foreground/60"
          style={{ left: `${f.left}%`, fontSize: f.size, animationDelay: `${f.delay}s`, animationDuration: `${f.duration}s` }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}
