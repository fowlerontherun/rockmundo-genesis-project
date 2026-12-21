import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { getGearImage } from "@/utils/gearImages";

export function GearArtwork({
  category,
  subcategory,
  image_url,
}: {
  category: string;
  subcategory?: string | null;
  image_url?: string | null;
}) {
  return (
    <ArtworkImage
      src={image_url}
      fallback={getGearImage(category, subcategory)}
      className="h-16 w-20 shrink-0 rounded-md border bg-black/30 object-contain"
    />
  );
}
