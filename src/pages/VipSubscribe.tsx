import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Crown, Check, Zap, Building2, Radio, Users, Sparkles, Loader2, Music, Mic2, MapPin, Heart, Trophy, MessageSquare, Store, Shield, Volume2, Car } from "lucide-react";
import { useVipStatus } from "@/hooks/useVipStatus";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { CurrencySelector } from "@/components/shop/CurrencySelector";
import { useCheckoutCurrency } from "@/hooks/useCheckoutCurrency";
import { CHECKOUT_PRICING, CURRENCY_META, formatMinor, type CheckoutProductKey } from "@/lib/checkoutCurrency";

interface VipTier {
  name: string;
  pricingKey: CheckoutProductKey;
  monthsCovered: number;
  priceId: string;
  productId: string;
  period: string;
  savings: string | null;
  popular?: boolean;
}

const VIP_TIERS: Record<string, VipTier> = {
  monthly: {
    name: "Monthly",
    pricingKey: "vipMonthly",
    monthsCovered: 1,
    priceId: "price_1UBELBAzic6whdusjOCsQbdF",
    productId: "prod_VBbXz66OPT2U0y",
    period: "per month",
    savings: null,
  },
  quarterly: {
    name: "Quarterly",
    pricingKey: "vipQuarterly",
    monthsCovered: 3,
    priceId: "price_1UBERSAzic6whdusO8BLmZKr",
    productId: "prod_VBbXz66OPT2U0y",
    period: "every 3 months",
    savings: "17% off",
  },
  annual: {
    name: "Annual",
    pricingKey: "vipAnnual",
    monthsCovered: 12,
    priceId: "price_1UBERxAzic6whdusmQfyWRKO",
    productId: "prod_VBbXz66OPT2U0y",
    period: "per year",
    savings: "33% off",
    popular: true,
  },
};

const VIP_FEATURES = [
  { icon: Building2, title: "Business Empire", description: "Create holding companies, record labels, security firms, merch factories, studios, venues, and more" },
  { icon: Radio, title: "Radio Chart Voting", description: "Vote on radio song rankings and directly influence the in-game music charts" },
  { icon: Music, title: "Song Recording & Release", description: "Record songs in studios, release singles and albums, and earn royalties from streaming and sales" },
  { icon: Mic2, title: "Live Gig Audio", description: "Hear AI-generated audio during gig reviews — an immersive VIP-only playback experience" },
  { icon: MapPin, title: "World Touring", description: "Book gigs across cities worldwide, travel with your band, and build regional fame" },
  { icon: Car, title: "VIP Travel Concierge", description: "Never miss a booked show or accepted Top of the Pops appearance: automatic chauffeur-driven limo or private jet travel is arranged when you are in the wrong city" },
  { icon: Users, title: "Hire Employees & Crew", description: "Staff your businesses with managers, guards, and roadies. Hire touring crew for your band" },
  { icon: Heart, title: "Social & Relationships", description: "Build deep character relationships — romance, rivalries, band drama, and family legacies" },
  { icon: Trophy, title: "Awards & Nominations", description: "Get nominated for in-game award shows, walk the red carpet, and win prestigious prizes" },
  { icon: MessageSquare, title: "VIP Chat Channels", description: "Access exclusive VIP-only chat rooms and social features within the community" },
  { icon: Store, title: "Merchandise & Sales", description: "Design and sell band merchandise, manage physical product manufacturing and distribution" },
  { icon: Shield, title: "PR & Media Control", description: "Run press campaigns, manage media appearances, and control your public image" },
  { icon: Volume2, title: "Streaming & Royalties", description: "Distribute music to streaming platforms, track daily plays, and collect royalty earnings" },
];

export default function VipSubscribe() {
  const { data: vipStatus, isLoading } = useVipStatus();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const { currency } = useCheckoutCurrency();

  const handleSubscribe = async (tierId: keyof typeof VIP_TIERS) => {
    setLoadingTier(tierId);
    
    try {
      const tier = VIP_TIERS[tierId];
      
      const { data, error } = await supabase.functions.invoke('create-vip-checkout', {
        body: { priceId: tier.priceId, currency },
      });

      if (error) throw error;
      
      if (data?.url) {
        window.open(data.url, '_blank');
      }
    } catch (err: any) {
      console.error('Checkout error:', err);
      toast({
        title: "Checkout Error",
        description: err.message || "Failed to start checkout. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoadingTier(null);
    }
  };

  const handleManageSubscription = async () => {
    setLoadingTier('manage');
    
    try {
      const { data, error } = await supabase.functions.invoke('customer-portal');

      if (error) throw error;
      
      if (data?.url) {
        window.open(data.url, '_blank');
      }
    } catch (err: any) {
      console.error('Portal error:', err);
      toast({
        title: "Portal Error",
        description: err.message || "Failed to open billing portal. Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoadingTier(null);
    }
  };

  if (isLoading) {
    return (
      <FMPageScaffold title="VIP Membership" icon={Crown} backTo="/hub/premium-store">
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
        </div>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      title="VIP Membership"
      subtitle="Unlock companies, venues, radio influence, and more."
      icon={Crown}
      backTo="/hub/premium-store"
    >

      {/* Hero Section */}
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-amber-500/20 to-yellow-500/20 border border-amber-500/30">
          <Crown className="h-5 w-5 text-amber-500" />
          <span className="font-semibold text-amber-400">VIP Membership</span>
        </div>
        
        <h1 className="text-3xl md:text-4xl font-bold">
          Build Your Music Empire
        </h1>
        
        <p className="text-muted-foreground max-w-xl mx-auto">
          Unlock the full power of your music career. Create companies, own venues, 
          influence radio charts, and dominate the industry.
        </p>
      </div>

      {/* Current Status Banner (for VIP users) */}
      {vipStatus?.isVip && (
        <Card className="bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/10 border-amber-500/30">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Crown className="h-10 w-10 text-amber-500" />
                <div>
                  <h3 className="font-semibold text-lg text-amber-400">
                    {vipStatus.subscriptionType === "trial" ? "Your Free VIP Trial Is Active!" : "You\'re a VIP Member!"}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {vipStatus.daysRemaining} days remaining • 
                    Expires {vipStatus.expiresAt && format(vipStatus.expiresAt, 'MMMM d, yyyy')}
                  </p>
                  {vipStatus.subscriptionType === "trial" && (
                    <p className="mt-1 text-sm text-muted-foreground">No payment is needed to enjoy the rest of your free trial.</p>
                  )}
                </div>
              </div>
              {vipStatus.subscriptionType === "paid" ? (
                <Button
                  onClick={handleManageSubscription}
                  variant="outline"
                  className="border-amber-500/30 hover:bg-amber-500/10"
                  disabled={loadingTier === 'manage'}
                >
                  {loadingTier === 'manage' ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  Manage Subscription
                </Button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => navigate("/recording-studio")} className="gap-2">
                    <Mic2 className="h-4 w-4" />Try recording
                  </Button>
                  <Button onClick={() => navigate("/social")} variant="outline" className="gap-2">
                    <Users className="h-4 w-4" />Explore the community
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Currency Selector */}
      <div className="flex justify-center">
        <CurrencySelector />
      </div>

      {/* Pricing Cards */}
      <div className="grid gap-6 md:grid-cols-3">
        {Object.entries(VIP_TIERS).map(([tierId, tier]) => (
          <Card 
            key={tierId}
            className={`relative ${tier.popular 
              ? 'border-amber-500 bg-gradient-to-br from-amber-500/10 via-background to-background shadow-lg shadow-amber-500/10' 
              : 'border-border'
            }`}
          >
            {tier.popular && (
              <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-500 text-black">
                Most Popular
              </Badge>
            )}
            
            <CardHeader className="text-center pb-2">
              <CardTitle className="text-xl">{tier.name}</CardTitle>
              {tier.savings && (
                <Badge variant="outline" className="w-fit mx-auto text-green-500 border-green-500/30">
                  {tier.savings}
                </Badge>
              )}
            </CardHeader>
            
            <CardContent className="space-y-6">
              <div className="text-center">
                <span className="text-4xl font-bold">
                  {formatMinor(CHECKOUT_PRICING[tier.pricingKey][currency], currency)}
                </span>
                <span className="text-muted-foreground"> {tier.period}</span>
                {tier.monthsCovered > 1 && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {formatMinor(
                      Math.round(CHECKOUT_PRICING[tier.pricingKey][currency] / tier.monthsCovered),
                      currency,
                    )}
                    /month
                  </p>
                )}
                <p className="text-xs text-muted-foreground mt-1">
                  Billed in {CURRENCY_META[currency].name}
                </p>
              </div>

              <ul className="space-y-2">
                <li className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-green-500 shrink-0" />
                  <span>All 13+ VIP features included</span>
                </li>
                <li className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-green-500 shrink-0" />
                  <span>Create & manage companies</span>
                </li>
                <li className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-green-500 shrink-0" />
                  <span>Radio voting & chart influence</span>
                </li>
                <li className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-green-500 shrink-0" />
                  <span>Record, release & earn royalties</span>
                </li>
                <li className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-green-500 shrink-0" />
                  <span>Automatic limo & private jet gig travel</span>
                </li>
                <li className="flex items-center gap-2 text-sm">
                  <Check className="h-4 w-4 text-green-500 shrink-0" />
                  <span>VIP gig audio & social features</span>
                </li>
              </ul>

              <Button
                onClick={() => handleSubscribe(tierId)}
                disabled={loadingTier !== null}
                className={`w-full ${tier.popular 
                  ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black' 
                  : ''
                }`}
                variant={tier.popular ? "default" : "outline"}
              >
                {loadingTier === tierId ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4 mr-2" />
                )}
                {vipStatus?.subscriptionType === 'paid' ? 'Switch Plan' : 'Subscribe Now'}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Features Section */}
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-center">Everything You Unlock</h2>
        <p className="text-center text-muted-foreground max-w-lg mx-auto">
          VIP opens up the full RockMundo experience — from business empires to award shows.
        </p>
        
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {VIP_FEATURES.map((feature, i) => (
            <Card key={i} className="bg-card/50 hover:border-amber-500/30 transition-colors">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-amber-500/10 p-2">
                    <feature.icon className="h-5 w-5 text-amber-500" />
                  </div>
                  <h3 className="font-semibold text-sm">{feature.title}</h3>
                </div>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* FAQ Section */}
      <div className="space-y-4 max-w-2xl mx-auto">
        <h2 className="text-xl font-bold text-center">Frequently Asked Questions</h2>
        
        <Card>
          <CardContent className="p-4 space-y-4">
            <div>
              <h4 className="font-medium">Can I cancel anytime?</h4>
              <p className="text-sm text-muted-foreground">
                Yes! You can cancel your subscription at any time. You'll keep VIP access until your current period ends.
              </p>
            </div>
            <div>
              <h4 className="font-medium">What payment methods do you accept?</h4>
              <p className="text-sm text-muted-foreground">
                We accept all major credit cards, debit cards, and various local payment methods through Stripe.
              </p>
            </div>
            <div>
              <h4 className="font-medium">Will my subscription auto-renew?</h4>
              <p className="text-sm text-muted-foreground">
                Yes, subscriptions renew automatically. You can manage or cancel via the billing portal.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Back Button */}
      <div className="text-center">
        <Button variant="ghost" onClick={() => navigate(-1)}>
          ← Back to Game
        </Button>
      </div>
    </FMPageScaffold>
  );
}
