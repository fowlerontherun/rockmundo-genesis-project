import { gigDisplayStatus } from '@/utils/gigDisplayStatus';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { format, differenceInDays } from "date-fns";
import { MapPin, Clock, Music, DollarSign, Calendar, AlertCircle, ArrowRight, Share2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { TicketSalesDisplay } from "@/components/gig/TicketSalesDisplay";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { AvatarShareStudio } from "@/features/shareable-moments/CharacterShareStudio";
import type { ShareMoment } from "@/features/shareable-moments/types";

interface GigDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gigId: string;
  bandId?: string; // Optional - will be fetched from gig if not provided
}

export function GigDetailsDialog({ open, onOpenChange, gigId }: GigDetailsDialogProps) {
  const navigate = useNavigate();
  const [shareMoment, setShareMoment] = useState<ShareMoment | null>(null);

  // Fetch gig details. Ticket sales are authoritative server-side state, so this
  // query must render the persisted prediction rather than recalculating a second
  // client-only forecast that can disagree with the daily sales simulation.
  const { data: gig, isLoading: gigLoading } = useQuery({
    queryKey: ['gig-details', gigId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('gigs')
        .select(`
          *,
          venues!gigs_venue_id_fkey(id, name, location, capacity, prestige_level, city_id)
        `)
        .eq('id', gigId)
        .single();
      
      if (error) throw error;
      return data;
    },
    enabled: open && !!gigId,
    refetchInterval: open ? 60_000 : false,
  });

  if (!open) return null;

  const venue = gig?.venues;
  const scheduledDate = gig?.scheduled_date ? new Date(gig.scheduled_date) : new Date();
  const daysUntilGig = differenceInDays(scheduledDate, new Date());
  const ticketsSold = Number(gig?.tickets_sold || 0);
  const venueCapacity = Number(venue?.capacity || 100);
  const storedPrediction = Number(gig?.predicted_tickets || gig?.estimated_attendance || 0);
  const predictedSales = Math.min(
    venueCapacity,
    Math.max(ticketsSold, Number.isFinite(storedPrediction) ? storedPrediction : ticketsSold),
  );

  const createGigPoster = () => {
    if (!gig || !venue) return;
    setShareMoment({
      version: 1,
      type: "gig_result",
      id: `promo:${gig.id}`,
      eyebrow: "LIVE",
      headline: venue.name || "RockMundo Live",
      subheadline: venue.location || "Upcoming RockMundo gig",
      metrics: [
        { label: "Date", value: format(scheduledDate, "MMM d, yyyy") },
        { label: "Time", value: format(scheduledDate, "h:mm a") },
        { label: "Tickets", value: `${ticketsSold.toLocaleString()} / ${venueCapacity.toLocaleString()}` },
        { label: "Price", value: `${Number(gig.ticket_price || 0).toLocaleString()}` },
      ],
      destinationUrl: `${window.location.origin}/gigs/perform/${gig.id}`,
      referralCode: null,
      ticketSalesRatio: venueCapacity > 0 ? ticketsSold / venueCapacity : null,
      visualTheme: "neon",
      visualLayout: "hero",
      createdAt: new Date().toISOString(),
    });
  };

  const handleGoToPerform = () => {
    onOpenChange(false);
    navigate(`/gigs/perform/${gigId}`);
  };

  const displayStatus = gig ? gigDisplayStatus(gig as typeof gig & { scheduled_end?: string; result_ready_at?: string }) : 'scheduled';
  const actionLabel = displayStatus === 'completed'
    ? 'View Performance'
    : displayStatus === 'processing_outcome'
      ? 'Check Results'
      : displayStatus === 'in_progress'
        ? 'Open Gig Viewer'
        : 'Open Gig Preparation';

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Music className="h-5 w-5" />
            Gig Details
          </DialogTitle>
          <DialogDescription>
            {venue?.name || 'Loading...'}
          </DialogDescription>
        </DialogHeader>

        {gigLoading ? (
          <div className="flex justify-center py-8">
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
          </div>
        ) : gig ? (
          <div className="space-y-4">
            <Card>
              <CardContent className="grid gap-3 pt-4 sm:grid-cols-2">
                <div className="flex items-start gap-2 text-sm sm:col-span-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div>
                    <span className="font-medium">{venue?.name}</span>
                    {venue?.location ? <span className="text-muted-foreground"> · {venue.location}</span> : null}
                  </div>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{format(scheduledDate, 'EEE, MMM d, yyyy')}</span>
                </div>
                <div className="flex items-start gap-2 text-sm">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{format(scheduledDate, 'h:mm a')}</span>
                </div>
                <div className="flex items-center gap-2 text-sm sm:col-span-2">
                  <Badge variant="outline">{displayStatus === 'processing_outcome' ? 'Processing results' : displayStatus.replace(/_/g, ' ')}</Badge>
                  {daysUntilGig > 0 ? <span className="text-muted-foreground">{daysUntilGig} days away</span> : null}
                  <span className="ml-auto flex items-center gap-1 text-muted-foreground">
                    <DollarSign className="h-4 w-4" />
                    {gig.ticket_price || 0} per ticket
                  </span>
                </div>
              </CardContent>
            </Card>

            {gig.status === 'scheduled' ? (
              <TicketSalesDisplay
                ticketsSold={ticketsSold}
                predictedTickets={predictedSales}
                venueCapacity={venueCapacity}
              />
            ) : null}

            {gig.status === 'scheduled' ? (
              <Button variant="outline" className="w-full" onClick={createGigPoster}>
                <Share2 className="mr-2 h-4 w-4" />
                Create gig poster
              </Button>
            ) : null}

            <Button className="w-full" onClick={handleGoToPerform}>
              <Music className="mr-2 h-4 w-4" />
              {actionLabel}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <AlertCircle className="h-8 w-8 mx-auto mb-2" />
            <p>Could not load gig details</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
      {shareMoment && <AvatarShareStudio moment={shareMoment} open={true} onOpenChange={(next) => { if (!next) setShareMoment(null); }} />}
    </>
  );
}
