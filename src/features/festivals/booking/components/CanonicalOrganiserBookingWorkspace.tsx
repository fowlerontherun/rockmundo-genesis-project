import { TabsContent } from "@/components/ui/tabs";
import { FestivalArtistScheduleFinaliser } from "../../scheduling/components/FestivalArtistScheduleFinaliser";
import { useFestivalBookingRealtime } from "../b7CollaborationVoting";
import { useFestivalOffers, useOrganiserFestivalApplications } from "../hooks";
import { OrganiserApplicationQueue } from "./OrganiserApplicationQueue";
import { OrganiserContractQueue } from "./OrganiserContractQueue";
import { OrganiserFestivalFanVotingPanel } from "./FestivalB7Panels";
import { OrganiserOfferQueue } from "./OrganiserOfferQueue";
import { OrganiserSetlistQueue } from "./OrganiserSetlistQueue";
import { SectionTabs, SectionTabsList, SectionTab } from "@/components/hub/SectionTabs";

export function CanonicalOrganiserBookingWorkspace({
  editionId,
}: {
  editionId?: string;
}) {
  useFestivalBookingRealtime(`organiser-${editionId ?? "none"}`);
  const applications = useOrganiserFestivalApplications(editionId);
  const offers = useFestivalOffers(undefined, editionId);
  const appData = applications.data ?? [];
  return (
    <SectionTabs param="bookings" defaultTab="new" tabs={["new", "review", "shortlisted", "waitlisted", "fan-voting", "offers", "signatures", "active", "lineup", "setlists"]}>
      <SectionTabsList label="Booking stages">
        <SectionTab tab="new" title="New" />
        <SectionTab tab="review" title="Under Review" />
        <SectionTab tab="shortlisted" title="Shortlisted" />
        <SectionTab tab="waitlisted" title="Waitlisted" />
        <SectionTab tab="fan-voting" title="Fan Voting" />
        <SectionTab tab="offers" title="Offers" />
        <SectionTab tab="signatures" title="Awaiting Signatures" />
        <SectionTab tab="active" title="Active Bookings" />
        <SectionTab tab="lineup" title="Lineup" />
        <SectionTab tab="setlists" title="Setlists" />
      </SectionTabsList>
      <TabsContent value="new">
        <OrganiserApplicationQueue
          title="New Applications"
          statuses={["submitted"]}
          applications={appData}
          isLoading={applications.isLoading}
          editionId={editionId}
        />
      </TabsContent>
      <TabsContent value="review">
        <OrganiserApplicationQueue
          title="Under Review"
          statuses={["under_review"]}
          applications={appData}
          isLoading={applications.isLoading}
          editionId={editionId}
        />
      </TabsContent>
      <TabsContent value="shortlisted">
        <OrganiserApplicationQueue
          title="Shortlisted"
          statuses={["shortlisted"]}
          applications={appData}
          isLoading={applications.isLoading}
          editionId={editionId}
        />
      </TabsContent>
      <TabsContent value="waitlisted">
        <OrganiserApplicationQueue
          title="Waitlisted"
          statuses={["waitlisted"]}
          applications={appData}
          isLoading={applications.isLoading}
          editionId={editionId}
        />
      </TabsContent>
      <TabsContent value="fan-voting">
        <OrganiserFestivalFanVotingPanel
          editionId={editionId}
          applications={appData}
        />
      </TabsContent>
      <TabsContent value="offers">
        <OrganiserOfferQueue offers={offers.data ?? []} />
      </TabsContent>
      <TabsContent value="signatures">
        <OrganiserContractQueue />
      </TabsContent>
      <TabsContent value="active">
        <OrganiserContractQueue />
      </TabsContent>
      <TabsContent value="lineup">
        {editionId ? (
          <FestivalArtistScheduleFinaliser editionId={editionId} />
        ) : (
          <p className="text-sm text-muted-foreground">Select a festival edition to manage the lineup.</p>
        )}
      </TabsContent>
      <TabsContent value="setlists">
        <OrganiserSetlistQueue editionId={editionId} />
      </TabsContent>
    </SectionTabs>
  );
}
