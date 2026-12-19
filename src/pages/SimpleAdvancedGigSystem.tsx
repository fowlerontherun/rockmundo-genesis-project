import { useSectionTab } from "@/hooks/useSectionTab";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Calendar, DollarSign, Users, Music, TrendingUp, LayoutGrid
} from "lucide-react";
import { Link } from "react-router-dom";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const SimpleAdvancedGigSystem = () => {
  const [menuTab, setMenuTab] = useSectionTab("upcoming", ["upcoming", "completed", "stats"]);

  return (
    <FMPageScaffold
      title="Advanced Gig System"
      subtitle="Simplified view of your performance schedule"
      icon={Music}
      backTo="/hub/band-live"
      kpis={[
        { label: "Total Gigs", value: 0, icon: Calendar },
        { label: "Earnings", value: "$0", icon: DollarSign },
        { label: "Attendance", value: 0, icon: Users },
      ]}
      headerActions={
        <Link to="/gigs">
          <Button size="sm">View Full Gig Manager</Button>
        </Link>
      }
    >
      <Tabs value={menuTab} onValueChange={setMenuTab}>
        <SummaryTabsList label="SimpleAdvancedGigSystem sections" className="grid-cols-2 md:grid-cols-3">
          <SummaryTab tab="upcoming" title="Upcoming" icon={LayoutGrid} />
          <SummaryTab tab="completed" title="Completed" icon={LayoutGrid} />
          <SummaryTab tab="stats" title="Statistics" icon={LayoutGrid} />
        </SummaryTabsList>

        <TabsContent value="upcoming" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Upcoming Performances</CardTitle>
              <CardDescription>Your scheduled gigs</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12 text-muted-foreground">
                <Calendar className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No upcoming gigs scheduled</p>
                <p className="text-sm mt-2">Book a gig to see it here</p>
                <Link to="/gigs">
                  <Button className="mt-4">Browse Venues</Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="completed" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Performance History</CardTitle>
              <CardDescription>Your past gigs and outcomes</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12 text-muted-foreground">
                <Music className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No completed gigs yet</p>
                <p className="text-sm mt-2">Perform at venues to build your history</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stats" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Performance Trends</CardTitle>
              <CardDescription>Track your improvement over time</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12 text-muted-foreground">
                <TrendingUp className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Not enough data yet</p>
                <p className="text-sm mt-2">Complete more gigs to see trends</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default SimpleAdvancedGigSystem;

