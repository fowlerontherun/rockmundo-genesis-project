import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Inbox } from "lucide-react";
import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { acceptGigOffer, rejectGigOffer } from "@/utils/gigOfferGenerator";
import { useParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useAdvancedGigs } from "@/hooks/useAdvancedGigs";
import { appearanceDetailHref, formatFestivalSetTime, FESTIVAL_APPEARANCE_HIGHLIGHT } from "@/features/festivals/appearances/bandFestivalAppearances";
import { Link } from "react-router-dom";
import { Calendar, Clock, AlertTriangle, Lock, Music, DollarSign, Handshake, Share2 } from "lucide-react";
import { AvatarShareStudio } from "@/features/shareable-moments/CharacterShareStudio";
import type { ShareMoment } from "@/features/shareable-moments/types";
import { supabase } from "@/integrations/supabase/client";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { SupportMarketplacePanel } from "@/features/support-bands/SupportMarketplacePanel";
import { ConfirmedSupportSlotsPanel } from "@/features/support-bands/ConfirmedSupportSlotsPanel";
import { SupportHistoryPanel } from "@/features/support-bands/SupportHistoryPanel";

export default function AdvancedGigSystem() {
  const { gigId } = useParams<{ gigId?: string }>();
  const { profileId } = useActiveProfile();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [pendingOfferId, setPendingOfferId] = useState<string | null>(null);
  const [userBandId, setUserBandId] = useState<string | null>(null);
  const [bandName, setBandName] = useState("Your band");
  const [bandLogoUrl, setBandLogoUrl] = useState<string | null>(null);
  const [shareMoment, setShareMoment] = useState<ShareMoment | null>(null);
  const supportMode = gigId === "support";
  const handleOfferAction = async (offerId: string, action: "accept" | "decline") => {
    if (pendingOfferId) return;
    setPendingOfferId(offerId);
    try {
      if (action === "accept") {
        const result = await acceptGigOffer(offerId);
        if (result.error) throw new Error(result.error);
        toast({ title: "Gig booked", description: "The offer is accepted and the gig is in your schedule." });
      } else {
        await rejectGigOffer(offerId);
        toast({ title: "Offer declined" });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["gig-offers", userBandId] }),
        queryClient.invalidateQueries({ queryKey: ["upcoming-gigs", userBandId] }),
        queryClient.invalidateQueries({ queryKey: ["scheduled-activities"] }),
      ]);
    } catch (error) {
      toast({ title: "Gig offer action failed", description: error instanceof Error ? error.message : "Please retry", variant: "destructive" });
    } finally { setPendingOfferId(null); }
  };

  useEffect(() => {
    if (!profileId) {
      setUserBandId(null);
      return;
    }

    void supabase
      .from("band_members")
      .select("band_id")
      .eq("profile_id", profileId)
      .limit(1)
      .maybeSingle()
      .then(({ data: member }) => setUserBandId(member?.band_id || null));
  }, [profileId]);

  useEffect(() => {
    if (!userBandId) { setBandLogoUrl(null); return; }
    void supabase.from("bands").select("name, logo_url").eq("id", userBandId).maybeSingle().then(({ data }) => {
      setBandName(data?.name || "Your band");
      setBandLogoUrl(data?.logo_url || null);
    });
  }, [userBandId]);

  const { offers, conflicts, lockouts, upcomingGigs, festivalAppearances, festivalsError, festivalsLoading, isLoading } = useAdvancedGigs(userBandId || undefined);

  if (isLoading) {
    return (
      <FMPageScaffold title={supportMode ? "Support Opportunities" : "Advanced Gig System"} icon={supportMode ? Handshake : Music} backTo="/hub/band-live">
        <p className="text-muted-foreground">Loading gig system data...</p>
      </FMPageScaffold>
    );
  }

  if (!userBandId) {
    return (
      <FMPageScaffold title={supportMode ? "Support Opportunities" : "Advanced Gig System"} icon={supportMode ? Handshake : Music} backTo="/hub/band-live">
        <Card>
          <CardHeader><CardTitle>{supportMode ? "Support Opportunities" : "Advanced Gig System"}</CardTitle></CardHeader>
          <CardContent><p className="text-muted-foreground">Join or create a band to manage gigs and support opportunities.</p></CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  if (supportMode) {
    return (
      <FMPageScaffold
        title="Support Opportunities"
        subtitle="Advertise availability, respond to support offers, manage confirmed slots, and build your band's support reputation."
        icon={Handshake}
        backTo="/hub/band-live"
      >
        <SupportMarketplacePanel bandId={userBandId} />
        <ConfirmedSupportSlotsPanel bandId={userBandId} />
        <SupportHistoryPanel bandId={userBandId} />
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      title="Advanced Gig System"
      subtitle="Manage offers, resolve conflicts, and track upcoming performances."
      icon={Music}
      backTo="/hub/band-live"
    >
      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">Pending Offers</CardTitle><Music className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{offers.length}</div><p className="text-xs text-muted-foreground mt-1">Awaiting response</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">Conflicts</CardTitle><AlertTriangle className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold text-orange-600">{conflicts.length}</div><p className="text-xs text-muted-foreground mt-1">Requires attention</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">Active Lockouts</CardTitle><Lock className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold text-red-600">{lockouts.length}</div><p className="text-xs text-muted-foreground mt-1">Temporary restrictions</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium">Upcoming Performances</CardTitle><Calendar className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{upcomingGigs.length + festivalAppearances.length}</div><p className="text-xs text-muted-foreground mt-1">Gigs & confirmed festival bookings</p></CardContent></Card>
      </div>

      <Tabs defaultValue={gigId === "upcoming" ? "upcoming" : "offers"} className="space-y-4">
        <SummaryTabsList label="Gig sections" className="grid-cols-2 lg:grid-cols-4">
          <SummaryTab tab="offers" title="Gig offers" icon={Inbox} description="Waiting for your answer" />
          <SummaryTab tab="conflicts" title="Conflicts" icon={AlertTriangle} description="Double bookings" />
          <SummaryTab tab="lockouts" title="Lockouts" icon={Lock} description="Temporary restrictions" />
          <SummaryTab tab="upcoming" title="Upcoming" icon={Calendar} description="Booked performances" />
        </SummaryTabsList>
        <TabsContent value="offers" className="space-y-4"><Card><CardHeader><CardTitle>Pending Gig Offers</CardTitle><CardDescription>Review and respond to incoming performance opportunities</CardDescription></CardHeader><CardContent>{offers.length === 0 ? <p className="text-sm text-muted-foreground">No pending offers at the moment.</p> : <div className="space-y-3">{offers.map((offer) => <div key={offer.id} className="flex items-start gap-4 p-4 rounded-lg border"><div className="flex-1 space-y-2"><div className="flex items-center justify-between"><p className="font-semibold">{offer.venue?.name || "Unknown Venue"}</p><Badge variant="outline" className="capitalize">{offer.slot_type}</Badge></div><div className="grid grid-cols-2 gap-2 text-sm"><div className="flex items-center gap-1 text-muted-foreground"><Calendar className="h-3 w-3" /><span>{new Date(offer.offered_date).toLocaleDateString()}</span></div><div className="flex items-center gap-1 text-muted-foreground"><DollarSign className="h-3 w-3" /><span>Payout: ${offer.base_payout}</span></div><div className="flex items-center gap-1 text-muted-foreground"><Clock className="h-3 w-3" /><span>Expires: {new Date(offer.expires_at).toLocaleDateString()}</span></div></div><div className="flex gap-2 pt-2"><Button size="sm" disabled={!!pendingOfferId} onClick={() => void handleOfferAction(offer.id, "accept")}>{pendingOfferId === offer.id ? "Updating…" : "Accept"}</Button><Button size="sm" variant="outline" asChild><Link to="/band/gigs">Discuss booking</Link></Button><Button size="sm" variant="ghost" disabled={!!pendingOfferId} onClick={() => void handleOfferAction(offer.id, "decline")}>Decline</Button></div></div></div>)}</div>}</CardContent></Card></TabsContent>
        <TabsContent value="conflicts" className="space-y-4"><Card><CardHeader><CardTitle>Scheduling Conflicts</CardTitle><CardDescription>Resolve double-bookings and timing issues</CardDescription></CardHeader><CardContent>{conflicts.length === 0 ? <p className="text-sm text-muted-foreground">No conflicts detected. All clear!</p> : <div className="space-y-3">{conflicts.map((conflict) => <div key={conflict.id} className="flex items-start gap-3 p-4 rounded-lg border border-orange-500/20 bg-orange-500/5"><AlertTriangle className="h-5 w-5 text-orange-600 mt-0.5" /><div className="flex-1 space-y-2"><p className="font-medium text-orange-600 dark:text-orange-400 capitalize">{conflict.conflict_type.replace(/_/g, " ")}</p><p className="text-sm text-muted-foreground">Detected: {new Date(conflict.detected_at).toLocaleString()}</p><Button size="sm" variant="outline" asChild><Link to={conflict.gig_id_1 ? `/gigs/perform/${conflict.gig_id_1}` : "/band/gigs"}>Review conflicting gig</Link></Button>{conflict.gig_id_2 && <Button size="sm" variant="outline" asChild><Link to={`/gigs/perform/${conflict.gig_id_2}`}>Review other gig</Link></Button>}</div></div>)}</div>}</CardContent></Card></TabsContent>
        <TabsContent value="lockouts" className="space-y-4"><Card><CardHeader><CardTitle>Activity Lockouts</CardTitle><CardDescription>Temporary restrictions on band activities</CardDescription></CardHeader><CardContent>{lockouts.length === 0 ? <p className="text-sm text-muted-foreground">No active lockouts. Full access to all activities!</p> : <div className="space-y-3">{lockouts.map((lockout) => <div key={lockout.id} className="flex items-start gap-3 p-4 rounded-lg border border-red-500/20 bg-red-500/5"><Lock className="h-5 w-5 text-red-600 mt-0.5" /><div className="flex-1 space-y-1"><p className="font-medium text-red-600 dark:text-red-400 capitalize">{lockout.activity_type.replace(/_/g, " ")} Locked</p><p className="text-sm text-muted-foreground">Until: {new Date(lockout.locked_until).toLocaleString()}</p>{lockout.reason && <p className="text-sm text-muted-foreground italic">{lockout.reason}</p>}</div></div>)}</div>}</CardContent></Card></TabsContent>
        <TabsContent value="upcoming" className="space-y-4"><Card><CardHeader><CardTitle>Upcoming Performances</CardTitle><CardDescription>Scheduled gigs and confirmed festival bookings</CardDescription></CardHeader><CardContent>{festivalsError && <p role="status" className="mb-3 text-sm text-amber-600">Festival bookings could not be loaded. Your regular gigs are still available.</p>}{festivalsLoading && <p className="mb-3 text-sm text-muted-foreground">Loading festival bookings…</p>}{festivalAppearances.map((appearance) => <div key={appearance.bookingId} className={`mb-3 rounded-lg border p-4 ${FESTIVAL_APPEARANCE_HIGHLIGHT}`}><div className="flex items-center justify-between gap-3"><strong>{appearance.festivalName}</strong><Badge>Festival</Badge></div><p className="mt-2 text-sm">{appearance.bandName} · {appearance.festivalDate} · {formatFestivalSetTime(appearance)}</p><p className="text-sm text-muted-foreground">{appearance.stageName || "Stage TBA"} · {appearance.cityName || "City TBA"}</p><div className="mt-3 flex gap-2"><Button asChild size="sm" variant="outline"><Link to={appearanceDetailHref(appearance)}>Festival details</Link></Button><Button size="sm" variant="outline" onClick={() => setShareMoment({ version: 1, type: "festival", id: appearance.bookingId, variant: /headlin/i.test(appearance.billingPosition || "") ? "headline" : "standard", eyebrow: appearance.billingPosition ? `${appearance.billingPosition.replace(/_/g, " ")} · FESTIVAL` : "FESTIVAL APPEARANCE", headline: appearance.festivalName, subheadline: `${appearance.bandName}${appearance.cityName ? ` · ${appearance.cityName}` : ""}`, metrics: [{ label: "Date", value: new Date(`${appearance.festivalDate}T12:00:00`).toLocaleDateString() }, { label: "Stage", value: appearance.stageName || "TBA" }, { label: "Set time", value: formatFestivalSetTime(appearance) }, ...(appearance.setMinutes ? [{ label: "Set length", value: `${appearance.setMinutes} min` }] : [])].slice(0,4), artworkUrl: appearance.heroImageReference || null, destinationUrl: `${window.location.origin}${appearanceDetailHref(appearance)}`, referralCode: null, createdAt: new Date().toISOString() })}><Share2 className="mr-1 h-3 w-3" />Share poster</Button></div></div>)}{upcomingGigs.length === 0 && festivalAppearances.length === 0 && !festivalsLoading ? <p className="text-sm text-muted-foreground">No upcoming gigs or confirmed festivals scheduled yet.</p> : upcomingGigs.length > 0 ? <div className="space-y-3">{upcomingGigs.map((gig: any) => <div key={gig.id} className="flex items-start gap-4 p-4 rounded-lg border"><div className="flex-1 space-y-2"><div className="flex items-center justify-between"><p className="font-semibold">{gig.venue?.name || "Unknown Venue"}</p><Badge variant={gig.status === "confirmed" ? "default" : "secondary"} className="capitalize">{gig.status}</Badge></div><div className="flex items-center gap-4 text-sm text-muted-foreground"><div className="flex items-center gap-1"><Calendar className="h-3 w-3" /><span>{new Date(gig.scheduled_date).toLocaleDateString()}</span></div>{gig.ticket_price && <div className="flex items-center gap-1"><DollarSign className="h-3 w-3" /><span>${gig.ticket_price} tickets</span></div>}</div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => window.location.assign(`/gigs/perform/${gig.id}`)}>View Details</Button><Button size="sm" variant="outline" onClick={() => setShareMoment({ version: 1, type: "gig_result", id: gig.id, eyebrow: "LIVE · UPCOMING GIG", headline: bandName, subheadline: `${gig.venue?.name || "Venue TBA"}${gig.venue?.city?.name ? ` · ${gig.venue.city.name}` : ""}`, metrics: [{ label: "Date", value: new Date(gig.scheduled_date).toLocaleDateString() }, { label: "Time", value: new Date(gig.scheduled_date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }, ...(gig.ticket_price ? [{ label: "Tickets", value: `${gig.ticket_price}` }] : []), ...(gig.venue?.capacity ? [{ label: "Capacity", value: Number(gig.venue.capacity).toLocaleString() }] : [])].slice(0,4), artworkUrl: bandLogoUrl, destinationUrl: `${window.location.origin}/gigs/perform/${gig.id}`, referralCode: null, createdAt: new Date().toISOString() })}><Share2 className="mr-1 h-3 w-3" />Share poster</Button></div></div></div>)}</div> : null}</CardContent></Card></TabsContent>
      </Tabs>
      {shareMoment && <AvatarShareStudio moment={shareMoment} open={true} onOpenChange={(open) => { if (!open) setShareMoment(null); }} />}
    </FMPageScaffold>
  );
}
