import { Link } from "react-router-dom";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { uiV2Class } from "@/config/uiV2";
import "@/components/fm/ui-v2.css";

import { destinations } from "./lifeDestinations";

export function LifeNavigation({ current }: { current: (typeof destinations)[number][0] }) {
  if (!uiV2Class) return null;
  return (
    <nav aria-label="My Life" className="rm-ui-v2 flex flex-wrap gap-1">
      {destinations.map(([label, path, scene]) => (
        <Link
          key={path}
          to={path}
          aria-current={label === current ? "page" : undefined}
          className="relative isolate flex min-h-11 flex-auto items-center justify-center overflow-hidden rounded-md border bg-black px-3 text-xs font-bold text-white hover:border-primary aria-[current=page]:border-primary aria-[current=page]:text-primary"
        >
          <ArtworkImage
            scene={scene}
            className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35"
          />
          {label}
        </Link>
      ))}
    </nav>
  );
}
