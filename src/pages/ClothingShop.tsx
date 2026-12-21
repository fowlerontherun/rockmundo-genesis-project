import { uiV2Class } from "@/config/uiV2";
import { LifeNavigation } from "@/components/character/LifeNavigation";
import { Link } from "react-router-dom";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ShoppingBag, Search, Filter } from "lucide-react";
import { useClothingMarketplace } from "@/hooks/useClothingMarketplace";
import { ClothingItemCard } from "@/components/clothing/ClothingItemCard";
import { CLOTHING_CATEGORIES, GENRE_STYLES, CATEGORY_EMOJIS, type ClothingCategory } from "@/utils/clothingQuality";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const ClothingShop = () => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [genre, setGenre] = useState<string>("all");

  const { listings, loading, isError, refetch, purchaseItem } = useClothingMarketplace({
    category: category === "all" ? undefined : category,
    genre: genre === "all" ? undefined : genre,
    search: search || undefined,
  });

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Clothing Shop"
      subtitle="Browse and buy player-designed clothing"
      icon={ShoppingBag}
      backTo="/shop"
    >

      {uiV2Class && <LifeNavigation current="Wardrobe" />}
      <div className="flex flex-wrap gap-2"><Button asChild variant="outline" size="sm"><Link to="/skin-store?tab=owned">My skins</Link></Button><Button asChild variant="outline" size="sm"><Link to="/avatar-designer">Manage appearance</Link></Button><Button asChild variant="outline" size="sm"><Link to="/clothing-designer">Clothing designer</Link></Button></div>
      {/* Filters */}
      <Card>
        <CardContent className="p-3 flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2 flex-1 min-w-[min(100%,200px)]">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search items..." aria-label="Search clothing"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-11"
            />
          </div>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="w-full sm:w-[160px] min-h-11">
              <Filter className="h-3 w-3 mr-1" />
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {CLOTHING_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {CATEGORY_EMOJIS[cat]} {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={genre} onValueChange={setGenre}>
            <SelectTrigger className="w-full sm:w-[160px] min-h-11">
              <SelectValue placeholder="Genre" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Genres</SelectItem>
              {GENRE_STYLES.map((g) => (
                <SelectItem key={g} value={g}>
                  {g.replace("_", " ").replace(/\b\w/g, (l) => l.toUpperCase())}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Results */}
      {loading ? (
        <p className="text-center text-muted-foreground py-8">Loading marketplace...</p>
      ) : isError ? (<div role="alert" className="space-y-2 py-6 text-center">Clothing marketplace unavailable. <Button variant="outline" onClick={() => void refetch()}>Retry</Button></div>) : listings.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <ShoppingBag className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">No clothing matches the current filters.</p>
            <Button variant="outline" className="mt-3" onClick={() => { setSearch(""); setCategory("all"); setGenre("all"); }}>Clear filters</Button>
            <Button asChild variant="outline" className="mt-3 ml-2"><Link to="/clothing-designer">Open Designer</Link></Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {listings.map((item) => (
            <ClothingItemCard
              key={item.id}
              item={item}
              purchasePending={purchaseItem.isPending}
              onPurchase={() => { if (!purchaseItem.isPending && !isError) purchaseItem.mutate(item); }}
            />
          ))}
        </div>
      )}
    </FMPageScaffold>
  );
};

export default ClothingShop;
