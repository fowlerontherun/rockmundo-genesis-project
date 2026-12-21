import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { useSectionTab } from "@/hooks/useSectionTab";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useGameData } from "@/hooks/useGameData";
import { useTwaaterAccount } from "@/hooks/useTwaaterAccount";
import { useTwaaterNotifications } from "@/hooks/useTwaaterNotifications";
import { TwaaterLogo } from "@/components/twaater/TwaaterLogo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Heart, Repeat2, MessageCircle, UserPlus, Quote, CheckCheck, Bell, ArrowLeft, LayoutGrid
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTwaaterRouteAccount } from "@/hooks/useTwaaterRouteAccount";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const notificationIcons: Record<string, typeof Heart> = {
  like: Heart,
  retwaat: Repeat2,
  reply: MessageCircle,
  follow: UserPlus,
  quote: Quote,
  mention: MessageCircle,
};

const notificationColors: Record<string, string> = {
  like: "text-red-500",
  retwaat: "text-green-500",
  reply: "text-[hsl(var(--twaater-purple))]",
  follow: "text-blue-500",
  quote: "text-orange-500",
  mention: "text-yellow-500",
};

export default function TwaaterNotifications() {
  const [menuTab, setMenuTab] = useSectionTab("all", ["all", "like", "reply", "retwaat", "follow"]);

  const { profile } = useGameData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { account: personaAccount, isLoading: personaLoading } = useTwaaterAccount("persona", profile?.id);
  const { account, isLoading: routeAccountLoading } = useTwaaterRouteAccount(personaAccount, searchParams.get("account"));
  const accountLoading = personaLoading || routeAccountLoading;
  const accountSuffix = account?.id ? `?account=${encodeURIComponent(account.id)}` : "";
  const backTo = account?.id ? `/twaater?account=${account.id}` : "/twaater";
  const { notifications, isLoading, error, refetch, markAsRead, markAllAsRead, unreadCount } = useTwaaterNotifications(account?.id);

  if (!profile || accountLoading || isLoading) {
    return (
      <FMPageScaffold className={uiV2Class} title="Notifications" icon={Bell} backTo={backTo}>
        <div className="flex items-center justify-center py-16"><p>Loading...</p></div>
      </FMPageScaffold>
    );
  }

  if (!account) {
    return (
      <FMPageScaffold className={uiV2Class} title="Notifications" icon={Bell} backTo={backTo}>
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">You need a Twaater account to view notifications.</p>
          </CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  if (error) {
    return (
      <FMPageScaffold className={uiV2Class} title="Notifications" icon={Bell} backTo={backTo}>
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <p className="text-muted-foreground">Notifications couldn't load.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
          </CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  const filterNotifications = (type?: string) => {
    if (!type || type === "all") return notifications;
    return notifications?.filter((n: any) => n.type === type);
  };

  const renderNotification = (notification: any) => {
    const Icon = notificationIcons[notification.type] || Bell;
    const colorClass = notificationColors[notification.type] || "text-muted-foreground";

    return (
      <div
        key={notification.id}
        className={`flex items-start gap-3 p-4 border-b cursor-pointer transition-colors hover:bg-[hsl(var(--twaater-purple)_/_0.05)] ${
          !notification.read_at ? "bg-[hsl(var(--twaater-purple)_/_0.1)]" : ""
        }`}
        style={{ borderColor: "hsl(var(--twaater-border))" }}
        onClick={() => {
          if (!notification.read_at) markAsRead(notification.id);
          if (notification.related_twaat_id) {
            navigate(`/twaater/twaat/${notification.related_twaat_id}${accountSuffix}`);
          } else if (notification.source_account?.handle) {
            navigate(`/twaater/${notification.source_account.handle}${accountSuffix}`);
          }
        }}
      >
        <div className={`p-2 rounded-full bg-background ${colorClass}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6">
              <AvatarFallback className="text-xs bg-[hsl(var(--twaater-purple)_/_0.2)]">
                {notification.source_account?.display_name?.[0] || "?"}
              </AvatarFallback>
            </Avatar>
            <span className="font-medium text-sm">
              {notification.source_account?.display_name || "Someone"}
            </span>
            {notification.source_account?.handle && (
              <span className="text-xs text-muted-foreground">
                @{notification.source_account.handle}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {notification.type === "like" && "liked your twaat"}
            {notification.type === "retwaat" && "retwaated your twaat"}
            {notification.type === "reply" && "replied to your twaat"}
            {notification.type === "follow" && "followed you"}
            {notification.type === "quote" && "quoted your twaat"}
            {notification.type === "mention" && "mentioned you"}
          </p>
          <span className="text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
          </span>
        </div>
        {!notification.read_at && (
          <div className="h-2 w-2 rounded-full bg-[hsl(var(--twaater-purple))]" />
        )}
      </div>
    );
  };

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Notifications"
      icon={Bell}
      backTo={backTo}
      backLabel="Back to Twaater"
      headerActions={
        unreadCount > 0 ? (
          <Button variant="outline" size="sm" onClick={() => markAllAsRead()} className="gap-1">
            <CheckCheck className="h-4 w-4" /> Mark all read
          </Button>
        ) : undefined
      }
    >
      <div className="rounded-sm border border-fm-border overflow-hidden" style={{ backgroundColor: "hsl(var(--twaater-bg))" }}>


        {/* Tabs */}
        <Tabs value={menuTab} onValueChange={setMenuTab} className="w-full">
          <SummaryTabsList label="TwaaterNotifications sections" className="grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
            <SummaryTab tab="all" title="All" icon={LayoutGrid} />
            <SummaryTab tab="like" title="Likes" icon={LayoutGrid} />
            <SummaryTab tab="reply" title="Replies" icon={LayoutGrid} />
            <SummaryTab tab="retwaat" title="Retwaats" icon={LayoutGrid} />
            <SummaryTab tab="follow" title="Follows" icon={LayoutGrid} />
          </SummaryTabsList>

          {["all", "like", "reply", "retwaat", "follow"].map((type) => (
            <TabsContent key={type} value={type} className="mt-0">
              <Card style={{ backgroundColor: "hsl(var(--twaater-card))", border: "none", borderRadius: 0 }}>
                <CardContent className="p-0">
                  {filterNotifications(type)?.length === 0 ? (
                    <div className="py-12 text-center text-muted-foreground">
                      <Bell className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p>No {type === "all" ? "" : type} notifications yet</p>
                    </div>
                  ) : (
                    filterNotifications(type)?.map(renderNotification)
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </FMPageScaffold>
  );
}