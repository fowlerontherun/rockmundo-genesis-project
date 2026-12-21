import { uiV2Class } from "@/config/uiV2";
import { usablePreviewFrames } from "@/features/clothing-preview/previewManifest";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { Link } from "react-router-dom";
import { Shirt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useClothingItems, useOwnedSkins, useSaveClothingCustomization } from "@/hooks/useSkinStore";
import { richGarmentSlot } from "@/features/clothing-preview/richGarmentVisuals";

export function OwnedClothingWardrobe({ profileId }: { profileId: string }) {
  const catalogue = useClothingItems(),
    owned = useOwnedSkins(profileId),
    save = useSaveClothingCustomization();
  const items = (catalogue.data ?? [])
    .filter((item) => ["top", "bottom", "footwear"].includes(richGarmentSlot(item)))
    .flatMap((item) => {
      const ownership = owned.data?.find((row) => row.item_type === "clothing" && row.item_id === item.id);
      return ownership ? [{ item, ownership }] : [];
    });
  const orderedItems = [...items].sort(
    (a, b) =>
      Number(b.ownership.is_equipped) - Number(a.ownership.is_equipped) ||
      a.item.name.localeCompare(b.item.name),
  );
  return (
    <div className="player-model-wardrobe" aria-label="Owned skin pack clothing">
      <div className="player-model-wardrobe__heading">
        <h3>Skin pack wardrobe</h3>
        <Button asChild variant="outline" size="sm">
          <Link to="/skin-store?tab=collections">
            <Shirt className="mr-1 h-4 w-4" />
            Skin packs
          </Link>
        </Button>
      </div>
      {catalogue.isError || owned.isError ? (
        <div role="alert">
          Clothing could not load.
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              void catalogue.refetch();
              void owned.refetch();
            }}
          >
            Retry
          </Button>
        </div>
      ) : catalogue.isPending || owned.isPending ? (
        <p role="status">Loading wardrobe…</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No skin pack clothes owned.</p>
      ) : (
        orderedItems.map(({ item, ownership }) => {
          const frames = uiV2Class ? usablePreviewFrames(item.preview_manifest) : [];
          const thumbnail = frames.find((frame) => frame.key === "front")?.url ?? frames[0]?.url;
          return (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-card p-3 text-sm"
            >
              {uiV2Class && (
                <div className="relative grid size-16 place-items-center overflow-hidden rounded border bg-black/30">
                  <Shirt aria-hidden="true" className="text-primary" />
                  <ArtworkImage src={thumbnail} className="absolute inset-0 h-full w-full object-cover" />
                </div>
              )}
              <span className="min-w-0 break-words font-medium">
                {uiV2Class && (
                  <span className="block text-xs uppercase text-primary">{richGarmentSlot(item)}</span>
                )}
                {item.name}
                <span className="block text-muted-foreground">
                  {ownership.is_equipped ? "Equipped" : "Owned"}
                </span>
              </span>
              <Button
                type="button"
                size="sm"
                className="min-h-10"
                variant={ownership.is_equipped ? "secondary" : "outline"}
                disabled={save.isPending}
                aria-label={`${ownership.is_equipped ? "Remove" : "Equip"} ${item.name}`}
                onClick={() =>
                  save.mutate({
                    profileId,
                    itemId: item.id,
                    variantKey: ownership.selected_variant_key,
                    zoneColours: ownership.customization_config ?? {},
                    equipped: !ownership.is_equipped,
                  })
                }
              >
                {ownership.is_equipped ? "Remove" : "Equip"}
              </Button>
            </div>
          );
        })
      )}
      {save.isError && (
        <p role="alert" className="text-xs text-destructive">
          {save.error.message}
        </p>
      )}
    </div>
  );
}
