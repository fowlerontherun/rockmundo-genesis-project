import { useSectionTab } from "@/hooks/useSectionTab";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { usePrimaryBand } from "@/hooks/usePrimaryBand";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Users, Music2, TrendingUp, DollarSign, Settings, UserPlus, LayoutGrid
} from "lucide-react";
import { Link } from "react-router-dom";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

const SimpleBandManager = () => {
  const [menuTab, setMenuTab] = useSectionTab("members", ["members", "songs", "performance"]);

  const { profileId } = useActiveProfile();
  const { data: bandData, isLoading } = usePrimaryBand();
  const band = bandData?.bands;
  
  const { data: members = [] } = useQuery({
    queryKey: ["band-members", band?.id],
    queryFn: async () => {
      if (!band?.id) return [];
      const { data } = await supabase
        .from("band_members")
        .select("*")
        .eq("band_id", band.id);
      return data || [];
    },
    enabled: !!band?.id,
  });

  if (isLoading) {
    return (
      <FMPageScaffold title="Band Manager" icon={Users} backTo="/hub/band-live">
        <p className="text-muted-foreground">Loading band data...</p>
      </FMPageScaffold>
    );
  }

  if (!band) {
    return (
      <FMPageScaffold title="Band Manager" icon={Users} backTo="/hub/band-live">
        <Card>
          <CardHeader>
            <CardTitle>No Band Found</CardTitle>
            <CardDescription>Create or join a band to get started</CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/bands/browse">
              <Button>
                <UserPlus className="h-4 w-4 mr-2" />
                Go to Bands Page
              </Button>
            </Link>
          </CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      title={band.name}
      subtitle={`${band.genre} • ${members.length} members`}
      icon={Users}
      backTo="/hub/band-live"
      headerActions={
        <Link to="/bands/browse">
          <Button variant="outline" size="sm">
            <Settings className="h-4 w-4 mr-2" />
            Advanced Settings
          </Button>
        </Link>
      }
    >

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Fame</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{band.fame || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Chemistry</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{band.chemistry_level || 0}%</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Balance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${band.band_balance?.toLocaleString() || 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Weekly Fans</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{band.weekly_fans?.toLocaleString() || 0}</div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={menuTab} onValueChange={setMenuTab}>
        <SummaryTabsList label="SimpleBandManager sections" className="grid-cols-2 md:grid-cols-3">
          <SummaryTab tab="members" title="Members" icon={LayoutGrid} />
          <SummaryTab tab="songs" title="Songs" icon={LayoutGrid} />
          <SummaryTab tab="performance" title="Performance" icon={LayoutGrid} />
        </SummaryTabsList>

        <TabsContent value="members" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Band Members</CardTitle>
              <CardDescription>{members.length} active members</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {members.map((member) => (
                  <div key={member.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="font-medium">{member.user_id}</p>
                      <div className="flex gap-2 mt-1">
                        <Badge variant="outline">{member.instrument_role}</Badge>
                        {member.vocal_role && <Badge variant="outline">{member.vocal_role}</Badge>}
                        {member.role === 'leader' && <Badge>Leader</Badge>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="songs">
          <Card>
            <CardHeader>
              <CardTitle>Band Repertoire</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12 text-muted-foreground">
                <Music2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Song catalog coming soon</p>
                <p className="text-sm mt-2">View and manage your band's songs</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="performance">
          <Card>
            <CardHeader>
              <CardTitle>Performance Stats</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="p-4 border rounded-lg">
                  <div className="flex items-center gap-2 text-muted-foreground mb-2">
                    <TrendingUp className="h-4 w-4" />
                    <span className="text-sm">Total Performances</span>
                  </div>
                  <p className="text-2xl font-bold">{band.performance_count || 0}</p>
                </div>
                <div className="p-4 border rounded-lg">
                  <div className="flex items-center gap-2 text-muted-foreground mb-2">
                    <DollarSign className="h-4 w-4" />
                    <span className="text-sm">Total Earnings</span>
                  </div>
                  <p className="text-2xl font-bold">${band.band_balance?.toLocaleString() || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default SimpleBandManager;