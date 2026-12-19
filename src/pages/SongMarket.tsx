import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Gavel, Music, Tag } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { ShoppingBag } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { useGameData } from "@/hooks/useGameData";
import { BrowseAuctionsTab } from "@/components/marketplace/BrowseAuctionsTab";
import { MyAuctionListingsTab } from "@/components/marketplace/MyAuctionListingsTab";
import { PurchasedSongsTab } from "@/components/marketplace/PurchasedSongsTab";
import { CreateListingTab } from "@/components/marketplace/CreateListingTab";

export default function SongMarket() {
  const [sectionTab, setSectionTab] = useSectionTab("browse", ["browse", "my-listings", "purchased"]);
  const { profile } = useGameData();
  const userId = profile?.user_id;

  if (!userId) {
    return (
      <div className="container mx-auto py-8">
        <p className="text-muted-foreground">Please log in to access the marketplace.</p>
      </div>
    );
  }

  return (
    <FMPageScaffold
      title="Song Marketplace"
      subtitle="Buy, sell, and auction original songs. Purchased songs cannot be resold."
      icon={ShoppingBag}
      backTo="/hub/music"
      backLabel="Back to Music Hub"
      headerActions={<CreateListingTab userId={userId} />}
    >
      <Tabs value={sectionTab} onValueChange={setSectionTab} className="space-y-6">
        <SummaryTabsList label="Song market sections" className="grid-cols-2 lg:grid-cols-3">
          <SummaryTab tab="browse" title="Browse auctions" icon={Gavel} description="Songs for sale" />
          <SummaryTab tab="my-listings" title="My listings" icon={Tag} description="Songs you are selling" />
          <SummaryTab tab="purchased" title="Purchased songs" icon={Music} description="Songs you bought" />
        </SummaryTabsList>

        <TabsContent value="browse">
          <BrowseAuctionsTab userId={userId} />
        </TabsContent>

        <TabsContent value="my-listings">
          <MyAuctionListingsTab userId={userId} />
        </TabsContent>

        <TabsContent value="purchased">
          <PurchasedSongsTab userId={userId} />
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
}
