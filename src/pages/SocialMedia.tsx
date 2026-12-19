import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Bell, Loader2, MessageSquare, TrendingUp, Video, Share2 } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useGameData } from "@/hooks/useGameData";
import { useTranslation } from "@/hooks/useTranslation";
import { useTwaaterAccount } from "@/hooks/useTwaaterAccount";
import { useTwaaterFeed } from "@/hooks/useTwaats";
import { TwaaterComposer } from "@/components/twaater/TwaaterComposer";
import { TwaaterFeed } from "@/components/twaater/TwaaterFeed";
import { TwaaterAccountSetup } from "@/components/twaater/TwaaterAccountSetup";
import { TwaaterMentionsFeed } from "@/components/twaater/TwaaterMentionsFeed";
import { useDailyTwaatXP } from "@/hooks/useDailyTwaatXP";
import { DikCokExperience } from "@/components/dikcok/DikCokExperience";
import { TrendingTwaats } from "@/components/twaater/TrendingTwaats";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const SocialMedia = () => {
  const [sectionTab, setSectionTab] = useSectionTab("twaater", ["twaater", "dikcok"]);
  const { profile } = useGameData();
  const { t } = useTranslation();
  const { account: twaaterAccount, isLoading: twaaterAccountLoading } =
    useTwaaterAccount("persona", profile?.id);
  const { feed: twaaterFeed, isLoading: twaaterFeedLoading } = useTwaaterFeed(
    twaaterAccount?.id,
  );
  const { twaatsPostedToday, xpEarnedToday, canEarnMore } =
    useDailyTwaatXP(twaaterAccount?.id);

  if (!profile) {
    return (
      <FMPageScaffold title={t('social.title')} subtitle={t('social.description')} icon={Share2} backTo="/hub/world-social">
        <Card>
          <CardHeader>
            <CardTitle>{t('twaater.title')}</CardTitle>
            <CardDescription>
              {t('social.createProfile')}
            </CardDescription>
          </CardHeader>
        </Card>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      title={t('social.title')}
      subtitle={t('social.description')}
      icon={Share2}
      backTo="/hub/world-social"
    >
      <Tabs value={sectionTab} onValueChange={setSectionTab} className="space-y-6">
        <SummaryTabsList label="Social media sections" className="grid-cols-2">
          <SummaryTab tab="twaater" title="Twaater" icon={MessageSquare} description="Posts and mentions" />
          <SummaryTab tab="dikcok" title="DikCok" icon={Video} description="Short videos" />
        </SummaryTabsList>

        <TabsContent value="twaater" className="space-y-6">
          {twaaterAccountLoading ? (
            <Card>
              <CardContent className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </CardContent>
            </Card>
          ) : !twaaterAccount ? (
            <TwaaterAccountSetup
              ownerType="persona"
              ownerId={profile?.id || ""}
              profileUsername={profile?.username || ""}
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8 space-y-6">
                <TwaaterComposer accountId={twaaterAccount.id} />

                <Tabs defaultValue="feed" className="space-y-4">
                  <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="feed">
                      <MessageSquare className="h-4 w-4 mr-2" />
                      Feed
                    </TabsTrigger>
                    <TabsTrigger value="trending">
                      <TrendingUp className="h-4 w-4 mr-2" />
                      Trending
                    </TabsTrigger>
                    <TabsTrigger value="mentions">
                      <Bell className="h-4 w-4 mr-2" />
                      Mentions
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="feed">
                    <TwaaterFeed
                      viewerAccountId={twaaterAccount.id}
                      feedType="feed"
                    />
                  </TabsContent>

                  <TabsContent value="trending">
                    <TrendingTwaats viewerAccountId={twaaterAccount.id} />
                  </TabsContent>

                  <TabsContent value="mentions">
                    <TwaaterMentionsFeed accountId={twaaterAccount.id} />
                  </TabsContent>
                </Tabs>
              </div>

              <div className="lg:col-span-4 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Your Stats</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Followers</span>
                      <span className="font-semibold text-lg">
                        {twaaterAccount.follower_count.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Following</span>
                      <span className="font-semibold text-lg">
                        {twaaterAccount.following_count.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">Fame Score</span>
                      <span className="font-semibold text-lg">
                        {Math.round(Number(twaaterAccount.fame_score))}
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Daily XP</CardTitle>
                    <CardDescription>Post to earn rewards</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Twaats today</span>
                      <span className="font-semibold">{twaatsPostedToday}/3</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">XP earned</span>
                      <span className="font-semibold text-primary">+{xpEarnedToday} XP</span>
                    </div>
                    {canEarnMore && (
                      <p className="text-xs text-muted-foreground">
                        Post {3 - twaatsPostedToday} more to reach daily cap!
                      </p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Tips</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <p className="text-muted-foreground">
                      • Link gigs and releases for +2 XP bonus
                    </p>
                    <p className="text-muted-foreground">
                      • Higher fame = more baseline followers
                    </p>
                    <p className="text-muted-foreground">
                      • Engage consistently for best outcomes
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="dikcok" className="space-y-6">
          <DikCokExperience profile={profile} />
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default SocialMedia;
