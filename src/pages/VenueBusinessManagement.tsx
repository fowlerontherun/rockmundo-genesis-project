import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Building2, Users, Calendar, Wrench, DollarSign } from "lucide-react";
import { useVenueStaff, useVenueBookings, useVenueFinancials } from "@/hooks/useVenueBusiness";
import { VipGate } from "@/components/company/VipGate";
import { VenueStaffManager, VenueBookingsManager, VenueShowsHistory, VenueUpgradesManager } from "@/components/venue-business";
import { supabase } from "@/integrations/supabase/client";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

export default function VenueBusinessManagement() {
  const { venueId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useSectionTab("bookings", ["bookings","staff","upgrades","finances"]);

  const { data: venue, isLoading: venueLoading } = useQuery({
    queryKey: ['venue-business', venueId],
    queryFn: async () => {
      if (!venueId) return null;

      let { data, error } = await supabase
        .from('venues')
        .select(`
          *,
          city:cities(name, country)
        `)
        .eq('id', venueId)
        .single();

      if (error || !data) {
        const { data: venueByCompany, error: companyError } = await supabase
          .from('venues')
          .select(`
            *,
            city:cities(name, country)
          `)
          .eq('company_id', venueId)
          .single();

        if (companyError) throw companyError;
        return venueByCompany;
      }

      return data;
    },
    enabled: !!venueId,
  });

  const actualVenueId = venue?.id;

  const { data: staff, isLoading: staffLoading, isError: staffError } = useVenueStaff(actualVenueId);
  const { data: bookings, isLoading: bookingsLoading, isError: bookingsError } = useVenueBookings(actualVenueId);
  const { data: financials, isLoading: financialsLoading, isError: financialsError, refetch: retryFinancials } = useVenueFinancials(tab === "finances" ? actualVenueId : undefined);

  const totalRevenue = financials?.filter(t => t.amount > 0).reduce((sum, t) => sum + Number(t.amount), 0) || 0;
  const totalExpenses = financials?.filter(t => t.amount < 0).reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0) || 0;
  const confirmedBookings = bookings?.filter(b => b.status === 'confirmed').length || 0;

  if (venueLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    );
  }

  if (!venue) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-12">
          <Building2 className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Venue Not Found</h2>
          <p className="text-muted-foreground mb-4">The venue you're looking for doesn't exist.</p>
          <Button onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </div>
    );
  }

  return (
    <VipGate feature="Venue Business Management" description="Manage your venue, staff, bookings, and upgrades.">
      <FMPageScaffold
        className={uiV2Class}
        title={venue.name}
        subtitle={`${venue.city?.name}, ${venue.city?.country}`}
        icon={Building2}
        backTo="/my-companies"
        backLabel="Back to Companies"
        headerActions={<Badge variant="outline" className="capitalize">{venue.venue_type}</Badge>}
      >
        {uiV2Class && <CareerFinanceHeader eyebrow="Business / Venue" scene="theatre" title={venue.name} description="Review bookings, venue staff, facilities and the recorded ledger." metrics={[{label:"Capacity",value:venue.capacity ?? "—"},{label:"Prestige",value:venue.prestige_level ?? "—"},{label:"Confirmed bookings",value:bookingsError || bookingsLoading || !bookings ? "—" : confirmedBookings}]} /> }
        <p className="text-sm text-muted-foreground">Capacity: {venue.capacity?.toLocaleString() ?? "Unavailable"} · Prestige: {venue.prestige_level ?? "Unavailable"}</p>
        <Tabs value={tab} onValueChange={setTab} className="space-y-3">
          <SummaryTabsList label="Management sections" className="grid-cols-2 lg:grid-cols-4">
            <SummaryTab tab="bookings" title="Shows & bookings" icon={Calendar} value={bookingsError ? "Unavailable" : bookingsLoading ? "Loading…" : bookings ? confirmedBookings : "Unavailable"} description="Confirmed bookings" />
            <SummaryTab tab="staff" title="Staff" icon={Users} value={staffError ? "Unavailable" : staffLoading ? "Loading…" : staff?.length ?? "Unavailable"} description="Staff roster" />
            <SummaryTab tab="upgrades" title="Upgrades" icon={Wrench} description="Venue facilities" />
            <SummaryTab tab="finances" title="Finances" icon={DollarSign} value={financialsError ? "Unavailable" : financialsLoading ? "Loading…" : !financials ? "View ledger" : "$" + (totalRevenue - totalExpenses).toLocaleString()} description="Net of loaded ledger entries" />
          </SummaryTabsList>

          <TabsContent value="bookings" className="space-y-4">
            {actualVenueId ? (
              <>
                <VenueShowsHistory venueId={actualVenueId} capacity={venue.capacity} />
                <VenueBookingsManager venueId={actualVenueId} />
              </>
            ) : (
              <Card><CardContent className="pt-6"><p className="text-center text-muted-foreground py-8">Venue not loaded</p></CardContent></Card>
            )}
          </TabsContent>

          <TabsContent value="staff">
            {actualVenueId ? (
              <VenueStaffManager venueId={actualVenueId} />
            ) : (
              <Card><CardContent className="pt-6"><p className="text-center text-muted-foreground py-8">Venue not loaded</p></CardContent></Card>
            )}
          </TabsContent>

          <TabsContent value="upgrades">
            {actualVenueId ? (
              <VenueUpgradesManager venueId={actualVenueId} />
            ) : (
              <Card><CardContent className="pt-6"><p className="text-center text-muted-foreground py-8">Venue not loaded</p></CardContent></Card>
            )}
          </TabsContent>

          <TabsContent value="finances">
            <Card>
              <CardContent className="pt-6">
                {financialsLoading ? <p role="status">Loading ledger…</p> : financialsError ? <div role="alert">Ledger unavailable. <Button variant="outline" onClick={() => void retryFinancials()}>Retry</Button></div> : financials && financials.length > 0 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-primary/10 border border-primary/30 rounded-lg">
                        <p className="text-sm text-muted-foreground">Total Revenue</p>
                        <p className="text-2xl font-bold text-primary">${totalRevenue.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-lg">
                        <p className="text-sm text-muted-foreground">Total Expenses</p>
                        <p className="text-2xl font-bold text-destructive">${totalExpenses.toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <h4 className="font-medium">Recent Transactions</h4>
                      {financials.slice(0, 10).map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between p-2 border rounded">
                          <div>
                            <p className="text-sm font-medium capitalize">{tx.transaction_type.replace(/_/g, ' ')}</p>
                            <p className="text-xs text-muted-foreground">{tx.description || 'No description'}</p>
                          </div>
                          <span className={tx.amount >= 0 ? 'text-primary' : 'text-destructive'}>
                            {tx.amount >= 0 ? '+' : ''}${Number(tx.amount).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <DollarSign className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No transactions yet</p>
                    <p className="text-sm">Revenue will appear here once events are hosted</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </FMPageScaffold>
    </VipGate>
  );
}
