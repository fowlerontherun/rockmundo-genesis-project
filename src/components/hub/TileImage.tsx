import { Skeleton } from "@/components/ui/skeleton";
import { useHubTileImage } from "@/hooks/useHubTileImage";
import { useTranslation } from "@/hooks/useTranslation";
import { cn } from "@/lib/utils";
import { tileKeyFor, type HubTile } from "./types";
import { useState } from 'react';

import { uiV2Class } from "@/config/uiV2";
import { tileScene } from "@/components/game-art/registry";
import { ArtworkFrame } from "@/components/game-art/GameArtwork";

export function TileImage(props: { tile: HubTile; className?: string }) {
  const scene = uiV2Class && tileScene(tileKeyFor(props.tile));
  const Icon = props.tile.icon;
  return scene ? (
    <ArtworkFrame format="background" scene={scene} sizes="(max-width: 600px) 48vw, 300px"
      className={props.className} placeholder={<Icon className="size-8" aria-hidden />} />
  ) : <LegacyImage {...props} />;
}

const LegacyImage = ({
  tile,
  className,
}: {
  tile: HubTile;
  className?: string;
}) => {
  const { t } = useTranslation();
  const { data: imageUrl, isLoading } = useHubTileImage(
    tileKeyFor(tile),
    tile.imagePrompt || t(tile.labelKey),
  );
  const Icon = tile.icon;
  const [failedUrl, setFailedUrl] = useState<string>();
  if (imageUrl && imageUrl !== failedUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        onError={() => setFailedUrl(imageUrl)}
        className={cn(
          "absolute inset-0 w-full h-full object-cover transition-transform duration-700",
          className,
        )}
      />
    );
  }
  if (isLoading) return <Skeleton className={cn("absolute inset-0", className)} />;
  return (
    <div className={cn("absolute inset-0 grid place-items-center bg-fm-panel-2", className)}>
      <Icon className="h-10 w-10 text-fm-accent/70" />
    </div>
  );
};
