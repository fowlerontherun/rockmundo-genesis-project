import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShoppingCart, Star } from "lucide-react";
import {
  CATEGORY_EMOJIS,
  RARITY_COLORS,
  type ClothingCategory,
} from "@/utils/clothingQuality";
import type { MarketplaceItem } from "@/hooks/useClothingMarketplace";

interface ClothingItemCardProps {
  item: MarketplaceItem;
  onPurchase?: (item: MarketplaceItem) => void;
  isOwn?: boolean;
  purchasePending?: boolean;
}

export const ClothingItemCard = ({ item, onPurchase, isOwn, purchasePending = false }: ClothingItemCardProps) => {
  const emoji = CATEGORY_EMOJIS[item.category as ClothingCategory] || "👕";
  const rarityClass = RARITY_COLORS[item.rarity] || RARITY_COLORS.common;

  return (
    <Card className="overflow-hidden flex flex-col rounded-xl motion-safe:transition-shadow hover:shadow-md group">
      <div className="relative h-36 bg-muted/30 flex items-center justify-center">
        <span className="text-5xl motion-safe:group-hover:scale-105 motion-safe:transition-transform">{emoji}</span>
        <Badge
          variant="outline"
          className={`absolute top-2 right-2 text-xs capitalize ${rarityClass}`}
        >
          {item.rarity}
        </Badge>
      </div>

      <CardContent className="p-4 gap-2 flex-1 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-xs text-muted-foreground capitalize">{item.category}</span>
          <span className="text-xs text-muted-foreground capitalize">{item.genre_style.replace("_", " ")}</span>
        </div>

        <h4 className="font-semibold text-foreground break-words">{item.name}</h4>

        {item.brand && (
          <p className="text-xs text-muted-foreground break-words">
            by {item.brand.brand_name}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="flex items-center gap-1">
            <Star className="h-3 w-3 text-warning" />
            Quality: {item.quality_score}
          </span>
          <span className="flex items-center gap-1">
            <Star className="h-3 w-3 text-primary" />
            Style: {item.style_score}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-auto">
          <span className="font-bold tabular-nums text-foreground">
            ${item.sale_price.toLocaleString()}
          </span>
          {isOwn ? (
            <span className="text-xs text-muted-foreground">
              Stock: {item.stock_quantity}
            </span>
          ) : onPurchase ? (
            <Button size="sm" disabled={purchasePending || item.stock_quantity <= 0} onClick={() => onPurchase(item)} className="gap-1 min-h-10">
              <ShoppingCart className="h-3 w-3" />
              {purchasePending ? "Please wait" : item.stock_quantity <= 0 ? "Sold out" : "Buy"}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
};
