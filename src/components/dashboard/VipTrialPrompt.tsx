import { Crown, Disc3, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useVipStatus } from "@/hooks/useVipStatus";

/** Small, actionable reminder on Today for players with an active free trial. */
export function VipTrialPrompt() {
  const { data: vipStatus } = useVipStatus();

  if (!vipStatus?.isVip || vipStatus.subscriptionType !== "trial") return null;

  return (
    <Card className="border-amber-500/40 bg-gradient-to-r from-amber-500/10 via-background to-background">
      <CardContent className="flex flex-col gap-3 pt-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <Crown className="mt-0.5 h-6 w-6 shrink-0 text-amber-500" aria-hidden="true" />
          <div className="space-y-1">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              Your free VIP trial is active
              {vipStatus.daysRemaining !== null && (
                <span className="rounded-full border border-amber-500/30 px-2 py-0.5 text-xs font-medium text-amber-500">
                  {vipStatus.daysRemaining} {vipStatus.daysRemaining === 1 ? "day" : "days"} left
                </span>
              )}
            </p>
            <p className="text-sm text-muted-foreground">
              Explore your VIP perks, try recording a song, then tell us what would make RockMundo better in the quick check-in below.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild size="sm" className="gap-2">
            <Link to="/vip-subscribe"><Sparkles className="h-4 w-4" />Explore VIP perks</Link>
          </Button>
          <Button asChild size="sm" variant="outline" className="gap-2">
            <Link to="/recording-studio"><Disc3 className="h-4 w-4" />Visit recording studio</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
