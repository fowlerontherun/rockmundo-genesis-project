import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useEffect, useState } from "react";
import { useGameData } from "@/hooks/useGameData";
import { useTwaaterAccount } from "@/hooks/useTwaaterAccount";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { TwaaterComposer } from "@/components/twaater/TwaaterComposer";
import { TwaaterFeed } from "@/components/twaater/TwaaterFeed";
import { TwaaterExploreFeed } from "@/components/twaater/TwaaterExploreFeed";
import { TrendingSection } from "@/components/twaater/TrendingSection";
import { TwaaterAccountSetup } from "@/components/twaater/TwaaterAccountSetup";
import { TwaaterNotificationsBell } from "@/components/twaater/TwaaterNotificationsBell";
import { TwaaterMentionsFeed } from "@/components/twaater/TwaaterMentionsFeed";
import { TwaaterAccountSwitcher } from "@/components/twaater/TwaaterAccountSwitcher";
import { TwaaterLogo } from "@/components/twaater/TwaaterLogo";
import { useTwaaterBookmarks } from "@/hooks/useTwaaterBookmarks";
import { TwaatCard } from "@/components/twaater/TwaatCard";
import { TrendingHashtags } from "@/components/twaater/TrendingHashtags";
import { WhoToFollow } from "@/components/twaater/WhoToFollow";
import { TwaaterSearch } from "@/components/twaater/TwaaterSearch";
import { Home, TrendingUp, AtSign, Bookmark, Search, Users, Compass, BarChart3 } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTwaaterRouteAccount } from "@/hooks/useTwaaterRouteAccount";
import { PhoneFrame } from "@/components/device/PhoneFrame";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const TwaaterBookmarksTab = ({ accountId }: { accountId?: string }) => {
  const { bookmarks, isLoading, error, refetch } = useTwaaterBookmarks(accountId);

  if (isLoading) {
    return (
      <Card style={{ backgroundColor: "hsl(var(--twaater-card))" }}>
        <CardContent className="py-12 text-center text-muted-foreground">Loading saved Twaats…</CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card style={{ backgroundColor: "hsl(var(--twaater-card))" }}>
        <CardContent className="py-12 text-center space-y-3">
          <p className="text-muted-foreground">Saved Twaats couldn't load.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="text-sm font-medium text-[hsl(var(--twaater-purple))] hover:underline"
          >
            Retry
          </button>
        </CardContent>
      </Card>
    );
  }

  if (!bookmarks || bookmarks.length === 0) {
    return (
      <Card style={{ backgroundColor: "hsl(var(--twaater-card))" }}>
        <CardContent className="py-12"><p className="text-center text-muted-foreground">No bookmarks yet</p></CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2 p-2">
      {bookmarks.map((bookmark: any) => (
        <TwaatCard key={bookmark.id} twaat={bookmark.twaat} viewerAccountId={accountId} />
      ))}
    </div>
  );
};


export default function Twaater() {
  const { profile } = useGameData();
  const ownerType = "persona" as const;
  const { account, isLoading: accountLoading } = useTwaaterAccount(ownerType, profile?.id);
  const [showDesktopSidebar, setShowDesktopSidebar] = useState(false);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAccountId = searchParams.get("account");
  const requestedTab = searchParams.get("tab");
  const validTabs = new Set(["feed", "explore", "search", "trending", "mentions", "bookmarks"]);
  const currentTab = requestedTab && validTabs.has(requestedTab) ? requestedTab : "feed";
  const {
    account: displayAccount,
    isLoading: routeAccountLoading,
    requestedAccountValid,
  } = useTwaaterRouteAccount(account, requestedAccountId);

  useEffect(() => {
    if (!requestedAccountId || routeAccountLoading || requestedAccountValid) return;
    const next = new URLSearchParams(searchParams);
    next.delete("account");
    setSearchParams(next, { replace: true });
  }, [requestedAccountId, routeAccountLoading, requestedAccountValid, searchParams, setSearchParams]);

  useEffect(() => {
    const media = window.matchMedia(uiV2Class ? "(min-width: 1536px)" : "(min-width: 1024px)");
    const sync = () => setShowDesktopSidebar(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const currentAccountId = displayAccount?.id;

  const handleTabChange = (tab: string) => {
    const next = new URLSearchParams(searchParams);
    if (tab === "feed") next.delete("tab");
    else next.set("tab", tab);
    setSearchParams(next, { replace: true });
  };

  const handleAccountSwitch = (accountId: string) => {
    const next = new URLSearchParams(searchParams);
    if (accountId === account?.id) next.delete("account");
    else next.set("account", accountId);
    setSearchParams(next, { replace: true });
  };

  if (!profile || accountLoading || routeAccountLoading) return (
    <FMPageScaffold className={uiV2Class} title="Twaater" icon={Home} backTo="/hub/world-social">
      <div className="flex items-center justify-center py-16"><p>Loading...</p></div>
    </FMPageScaffold>
  );

  if (!account) return (
    <FMPageScaffold className={uiV2Class} title="Twaater" icon={Home} backTo="/hub/world-social">
      <TwaaterAccountSetup ownerType={ownerType} ownerId={profile.id} profileUsername={profile.username} />
    </FMPageScaffold>
  );

  return (
    <FMPageScaffold className={uiV2Class} title="Twaater" icon={Home} backTo="/hub/world-social">
      <PhoneFrame label="Twaater app" workspace={Boolean(uiV2Class)}>
      <div className="rounded-sm border border-fm-border md:border-0" style={{ backgroundColor: "hsl(var(--twaater-bg))" }}>
        <div className={uiV2Class ? "flex min-w-0 gap-3" : "flex gap-6"}>
          <div className="flex-1 min-w-0">
            <div className={uiV2Class ? "border-b p-2 flex flex-wrap items-center justify-between gap-2" : "sticky top-0 z-50 border-b px-4 py-3 flex items-center justify-between"} style={{ backgroundColor: "hsl(var(--twaater-bg))", borderColor: "hsl(var(--twaater-border))" }}>
              <TwaaterLogo size="md" />
              <div className={uiV2Class ? "flex flex-wrap items-center gap-1" : "flex items-center gap-3"}>
                {currentAccountId && displayAccount?.handle && (
                  <button
                    onClick={() => navigate(`/twaater/${displayAccount.handle}?account=${encodeURIComponent(currentAccountId)}`)}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-full hover:bg-[hsl(var(--twaater-purple)_/_0.1)] transition-colors text-sm"
                  >
                    <Users className="h-4 w-4 text-[hsl(var(--twaater-purple))]" />
                    <span className="font-medium">{uiV2Class && displayAccount?.follower_count == null ? "—" : (displayAccount?.follower_count || 0).toLocaleString()}</span>
                    <span className="text-muted-foreground hidden sm:inline">followers</span>
                  </button>
                )}
                {displayAccount && profile.user_id && (
                  <TwaaterAccountSwitcher
                    currentAccount={displayAccount}
                    userId={profile.user_id}
                    profileId={profile.id}
                    onSwitch={handleAccountSwitch}
                  />
                )}
                {currentAccountId && (
                  <button
                    onClick={() => navigate(`/twaater/analytics?account=${currentAccountId}`)}
                    className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[hsl(var(--twaater-purple)_/_0.1)] transition-colors text-sm"
                    title="Analytics"
                  >
                    <BarChart3 className="h-4 w-4 text-[hsl(var(--twaater-purple))]" />
                  </button>
                )}
                {uiV2Class && currentAccountId && displayAccount?.owner_type === "persona" && <button type="button" className="rounded-md border px-2 py-1 text-xs font-medium" onClick={() => navigate(`/twaater/messages?account=${encodeURIComponent(currentAccountId)}`)}>Messages</button>}
                {currentAccountId && <TwaaterNotificationsBell accountId={currentAccountId} />}
              </div>
            </div>

            <Tabs value={currentTab} onValueChange={handleTabChange} className="w-full">
              <SummaryTabsList label="Twaater sections" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
                <SummaryTab tab="feed" title={<><span >Feed</span></>} icon={Home} />
                <SummaryTab tab="explore" title={<><span >Explore</span></>} icon={Compass} />
                <SummaryTab tab="search" title={<><span >Search</span></>} icon={Search} />
                <SummaryTab tab="trending" title={<><span >Trending</span></>} icon={TrendingUp} />
                <SummaryTab tab="mentions" title={<><span >Mentions</span></>} icon={AtSign} />
                <SummaryTab tab="bookmarks" title={<><span >Saved</span></>} icon={Bookmark} />
              </SummaryTabsList>

              <TabsContent value="feed" className="mt-0">
                <div className="border-b p-4" style={{ borderColor: "hsl(var(--twaater-border))" }}>
                  {currentAccountId && <TwaaterComposer accountId={currentAccountId} />}
                </div>
                <TwaaterFeed viewerAccountId={currentAccountId} feedType="feed" />
              </TabsContent>

              <TabsContent value="explore" className="mt-0">
                <TwaaterExploreFeed viewerAccountId={currentAccountId} />
              </TabsContent>

              <TabsContent value="search" className="mt-0 p-4">
                {currentAccountId && <TwaaterSearch currentAccountId={currentAccountId} />}
              </TabsContent>

              <TabsContent value="trending" className="mt-0"><TrendingSection viewerAccountId={currentAccountId} /></TabsContent>
              <TabsContent value="mentions" className="mt-0">{currentAccountId && <TwaaterMentionsFeed accountId={currentAccountId} />}</TabsContent>

              <TabsContent value="bookmarks" className="mt-0">
                <TwaaterBookmarksTab accountId={currentAccountId} />
              </TabsContent>
            </Tabs>
          </div>

          {showDesktopSidebar && (
            <div className={uiV2Class ? "hidden w-64 shrink-0 space-y-3 border-l p-2 2xl:block" : "hidden"}>
              <TrendingHashtags currentAccountId={currentAccountId} />
              {currentAccountId && <WhoToFollow currentAccountId={currentAccountId} />}
            </div>
          )}
        </div>
      </div>
      </PhoneFrame>
    </FMPageScaffold>
  );
}
