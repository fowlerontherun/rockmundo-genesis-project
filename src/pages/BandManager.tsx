import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { BandSquad } from "@/components/band/BandSquad";
import { BandHighlights } from "@/components/band/BandHighlights";
import { rememberBand, restoredBand } from "@/components/band/bandSelection";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { LayoutDashboard, MessageSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTranslation } from "@/hooks/useTranslation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useBandInvitationsRealtime } from "@/hooks/useBandInvitationsRealtime";
import { BandCreationForm } from "@/components/band/BandCreationForm";
import { BandOverview } from "@/components/band/BandOverview";
import { BandMemberCard } from "@/components/band/BandMemberCard";
import { AddTouringMember } from "@/components/band/AddTouringMember";
import { ChemistryDisplay } from "@/components/band/ChemistryDisplay";
import { BandChat } from "@/components/band/BandChat";
import { BandEarnings } from "@/components/band/BandEarnings";
import { BandFinancesTab } from "@/components/bands/BandFinancesTab";
import { BandRosterTab } from "@/components/bands/BandRosterTab";
import { InviteFriendToBand } from "@/components/band/InviteFriendToBand";
import { canShowBandInvite } from "@/services/bandInviteEligibility";
import { BandSettingsTab } from "@/components/band/BandSettingsTab";
import { BandStatusBanner } from "@/components/band/BandStatusBanner";
import { BandApplicationsList } from "@/components/band/BandApplicationsList";
import { BandInvitations } from "@/components/band/BandInvitations";

import { GigHistoryTab } from "@/components/band/GigHistoryTab";
import { BandRepertoireTab } from "@/components/band/BandRepertoireTab";
import { FameFansOverview } from "@/components/fame/FameFansOverview";
import {
  Calendar,
  DollarSign,
  History,
  Mic2,
  Package,
  Plus,
  Settings,
  Users,
  Music,
  Star,
  Library,
  Zap,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getUserBands } from "@/utils/bandStatus";
import { reactivateBand } from "@/utils/bandHiatus";
import { getBandStatusLabel, getBandStatusColor } from "@/utils/bandStatus";
import { useAutoGigExecution } from "@/hooks/useAutoGigExecution";
import { BandLiveWorkflowNav } from "@/components/band/BandLiveWorkflowNav";
import { OverviewGrid, OverviewPanel } from "@/components/hub/OverviewPanel";
import { bandOverviewMetrics } from "@/lib/bandOverviewMetrics";
import HubLayout from "@/components/hub/HubLayout";
import { bandHubNavigation } from "@/config/hubNavigation";
import { PageLoadingState } from "@/components/ui/page-state";

export default function BandManager() {
  const { profileId, userId } = useActiveProfile();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const recruitedBandId = searchParams.get("recruitedBand");
  const creatingBandPromo = searchParams.get("shareCreate") === "band";
  const [userBands, setUserBands] = useState<any[]>([]);
  const [selectedBandId, setSelectedBandId] = useState<string | null>(null);
  const [selectedBand, setSelectedBand] = useState<any>(null);
  const [bandDetailsError, setBandDetailsError] = useState<string | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [rosterSnapshot, setRosterSnapshot] = useState<{ bandId: string; profileId: typeof profileId; members: any[] } | null>(null);
  const rosterRequest = useRef(0);
  const [rosterVersion, setRosterVersion] = useState(0);
  const [rosterError,setRosterError] = useState(false);
  const [bandsError,setBandsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const activeProfileRef = useRef(profileId);
  const selectedBandRef = useRef(selectedBandId);
  const latestBandRequest = useRef(0);
  const switchingCharacter = activeProfileRef.current !== profileId;
  activeProfileRef.current = profileId;
  selectedBandRef.current = selectedBandId;

  // Enable auto-gig execution for the selected band
  useAutoGigExecution(selectedBandId);

  useEffect(() => {
    // Invalidate both pending band and roster requests on character switch.
    latestBandRequest.current += 1;
    rosterRequest.current += 1;
    setRosterSnapshot(null);
    setRosterError(false);
    setUserBands([]);
    setSelectedBandId(null);
    setSelectedBand(null);
    setMembers([]);
    setBandDetailsError(null);
    setBandsError(false);
    setLoading(Boolean(profileId));
    if (profileId) void loadUserBands();
  }, [profileId]);

  useEffect(() => {
    rosterRequest.current += 1;
    setRosterSnapshot(null);
    setRosterError(false);
    setSelectedBand(null);
    setMembers([]);
    setBandDetailsError(null);
    if (selectedBandId) {
      void loadBandDetails(selectedBandId);
    }
  }, [selectedBandId]);

  const loadUserBands = async () => {
    if (!profileId) return;

    try {
      const bands = await getUserBands(profileId, { throwOnError: Boolean(uiV2Class) });
      if (activeProfileRef.current !== profileId) return;

      // Filter out disbanded bands
      const activeBands = bands.filter(
        (b: any) => b.bands && b.bands.status !== "disbanded",
      );
      setBandsError(false);
      setUserBands(activeBands);

      // Auto-select first active band, or first hiatus band
      const activeFirst = activeBands.find(
        (b: any) => b.bands.status === "active",
      );
      const defaultBand = activeFirst || activeBands[0];

      if (defaultBand) {
        setSelectedBandId(current => activeBands.some((band:any) => band.band_id===current) ? current : uiV2Class ? restoredBand(profileId,activeBands,defaultBand.band_id) : defaultBand.band_id);
      } else {
        setSelectedBandId(null);
        setSelectedBand(null);
        setMembers([]);
      }
    } catch (error) {
      if (activeProfileRef.current === profileId) setBandsError(true);
      console.error("Error loading bands:", error);
    } finally {
      if (activeProfileRef.current === profileId) setLoading(false);
    }
  };

  const loadBandDetails = async (bandId: string) => {
    const sourceProfile = activeProfileRef.current;
    const request = ++latestBandRequest.current;
    const isCurrent = () => activeProfileRef.current === sourceProfile &&
      selectedBandRef.current === bandId && request === latestBandRequest.current;
    try {
      // Load band data
      const { data: band, error: bandError } = await supabase
        .from("bands")
        .select("*")
        .eq("id", bandId)
        .single();

      if (bandError) throw bandError;
      if (!band) throw new Error('The selected band could not be found.');
      if (!isCurrent()) return;
      setSelectedBand(band);
      await loadBandMembers(bandId, isCurrent);
      if (isCurrent()) setBandDetailsError(null);
    } catch (error) {
      console.error("Error loading band details:", error);
      if (!isCurrent()) return;
      setSelectedBand(null);
      setMembers([]);
      setBandDetailsError(error instanceof Error ? error.message : 'Could not load selected band');
    }
  };

  const loadBandMembers = async (bandId: string, parentIsCurrent = () => selectedBandRef.current === bandId) => {
    const sourceProfile = activeProfileRef.current;
    const request = ++rosterRequest.current;
    const isCurrent = () => parentIsCurrent() && activeProfileRef.current === sourceProfile && selectedBandRef.current === bandId && rosterRequest.current === request;
    if (isCurrent()) setRosterError(false);
    // First get all band members (including touring members with null user_id)
    const { data: bandMembersData, error: membersError } = await supabase
      .from("band_members")
      .select("*")
      .eq("band_id", bandId)
      .order("joined_at", { ascending: true });

    if (membersError) { if (isCurrent()) { setRosterSnapshot(null); setRosterError(true); toast({ title: "Could not load band members", description: membersError.message, variant: "destructive" }); } return; }
    if (!bandMembersData) {
      if (isCurrent()) { setMembers([]); setRosterSnapshot({ bandId, profileId: sourceProfile, members: [] }); }
      return;
    }

    // Get profile_ids that are not null (use profile_id to get the correct character)
    const profileIds = bandMembersData
      .map((m) => m.profile_id)
      .filter((id): id is string => id !== null);

    // Fetch profiles for human members only
    let profilesData: any[] = [];
    if (profileIds.length > 0) {
      const { data, error: profilesError } = await supabase
        .from("profiles")
        .select(uiV2Class ? "id, user_id, display_name, username, avatar_url, level" : "id, user_id, display_name, username")
        .in("id", profileIds);
      if (profilesError) { if (isCurrent()) { setRosterSnapshot(null); setRosterError(true); toast({ title: "Could not load member profiles", description: profilesError.message, variant: "destructive" }); } throw profilesError; }
      profilesData = data || [];
    }

    // Attach profile data to members using profile_id
    const membersWithProfiles = bandMembersData.map((member) => {
      if (member.profile_id) {
        const profile = profilesData.find((p) => p.id === member.profile_id);
        return { ...member, profiles: profile || null };
      }
      return { ...member, profiles: null };
    });

    if (isCurrent()) { setMembers(membersWithProfiles); setRosterSnapshot({ bandId, profileId: sourceProfile, members: membersWithProfiles }); }
  };

  const handleRemoveMember = async (memberId: string) => {
    try {
      const { error } = await supabase
        .from("band_members")
        .delete()
        .eq("id", memberId);

      if (error) throw error;

      toast({
        title: "Member Removed",
        description: "The band member has been removed",
      });

      if (selectedBandId) {
        await loadBandMembers(selectedBandId);
        setRosterVersion((version) => version + 1);
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to remove member",
        variant: "destructive",
      });
    }
  };

  const handleReactivate = async () => {
    if (!profileId || !selectedBandId) return;

    try {
      const result = await reactivateBand(selectedBandId, profileId);

      if (result.success) {
        toast({
          title: "Band Reactivated",
          description: "Your band is now active again",
        });
        await loadUserBands();
      } else if (result.conflicts && result.conflicts.length > 0) {
        toast({
          title: "Conflicts Detected",
          description: `${result.conflicts.length} member(s) need to resolve conflicts with other bands`,
          variant: "destructive",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to reactivate band",
        variant: "destructive",
      });
    }
  };

  // Invitation acceptance commits membership and status in one transaction.
  // Refresh both the manager summary and the independent roster subviews on
  // the accepted UPDATE; no subscription to the wider membership table needed.
  useBandInvitationsRealtime({
    filterColumn: "band_id",
    filterValue: selectedBandId,
    onChange: ({ eventType, status }) => {
      if (eventType === "UPDATE" && status === "accepted" && selectedBandId) {
        void loadBandMembers(selectedBandId);
        setRosterVersion((version) => version + 1);
      }
    },
  });

  const activeSection = (() => {
    const path = location.pathname;
    if (path.endsWith("/members")) return "members";
    if (path.endsWith("/fame")) return "fame";
    if (path.endsWith("/repertoire")) return "repertoire";
    if (path.endsWith("/history")) return "history";
    if (path.endsWith("/finances")) return "finances";
    if (path.endsWith("/chemistry")) return "chemistry";
    if (path.endsWith("/settings")) return "settings";
    const tab=searchParams.get("tab");
    if(uiV2Class && (tab==="chat" || tab==="earnings")) return tab;
    return "overview";
  })();

  const selectSection = (section: string) => {
    if(uiV2Class){
      const local=section==="chat"||section==="earnings";
      const params=new URLSearchParams(location.search);
      if(local) params.set("tab",section);
      else if(["chat","earnings"].includes(params.get("tab")??"")) params.delete("tab");
      navigate({pathname:local||section==="overview"?"/band":"/band/"+section,search:params.toString(),hash:location.hash});
      return;
    }
    const target = section === "overview" ? "/band" : `/band/${section}`;
    if (location.pathname !== target) navigate(target);
  };

  if ((uiV2Class && switchingCharacter) || loading || (selectedBandId && !bandDetailsError && selectedBand?.id !== selectedBandId)) {
    return (
      <HubLayout className={uiV2Class}
        title="Band"
        description="Manage your band, preparation and live performance workflow."
        icon={Users}
        overviewPath="/band"
        navigation={bandHubNavigation}
      >
        <PageLoadingState
          title="Loading Band"
          description="Finding your active band and membership details."
        />
      </HubLayout>
    );
  }

  if (bandDetailsError && userBands.length > 0) return <div role="alert" className="container mx-auto p-6 text-destructive">Could not load band details: {bandDetailsError} <button type="button" className="underline" onClick={() => selectedBandId && void loadBandDetails(selectedBandId)}>Retry</button></div>;

  if (uiV2Class && bandsError && !userBands.length) return <p role="alert" className="p-4">Band memberships unavailable. <Button onClick={()=>void loadUserBands()}>Retry</Button></p>;

  if (!selectedBand || userBands.length === 0) {
    return (
      <HubLayout className={uiV2Class}
        title="Band"
        description="Create a band, review invitations or find musicians before managing rehearsals and gigs."
        icon={Users}
        overviewPath="/band"
        navigation={bandHubNavigation}
        actions={[
          {
            label: "Browse bands",
            path: "/bands/browse",
            icon: Users,
            variant: "outline",
          },
          {
            label: "Find musicians",
            path: "/bands/finder",
            icon: Plus,
            variant: "outline",
          },
        ]}
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>No active band yet</CardTitle>
              <CardDescription>
                Create a band, browse existing bands or respond to invitations
                to unlock band management.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link to="/bands/browse">Browse bands</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/bands/finder">Find musicians</Link>
              </Button>
            </CardContent>
          </Card>
          <BandInvitations onMembershipChanged={loadUserBands} highlightedBandId={recruitedBandId} />
          <div className="lg:col-span-2">
            <BandCreationForm onBandCreated={loadUserBands} />
          </div>
        </div>
      </HubLayout>
    );
  }

  const currentMembership = selectedBand
    ? userBands.find((band) => band.band_id === selectedBand.id)
    : undefined;

  const isLeader = Boolean(
    (profileId && selectedBand.leader_id === profileId) ||
    (userId && selectedBand.leader_id === userId) ||
    currentMembership?.role === "leader" ||
    (profileId && currentMembership?.bands?.leader_id === profileId) ||
    (userId && currentMembership?.bands?.leader_id === userId),
  );

  const canInviteMembers = canShowBandInvite({
    isLeader,
    role: currentMembership?.role,
    bandStatus: selectedBand.status,
    isSoloArtist: !!selectedBand.is_solo_artist,
  });

  const bandTitle = selectedBand.is_solo_artist
    ? selectedBand.artist_name || selectedBand.name
    : selectedBand.name;
  const metrics = bandOverviewMetrics(selectedBand, rosterSnapshot && rosterSnapshot.bandId === selectedBand.id && rosterSnapshot.profileId === profileId ? rosterSnapshot.members : null);
  const selector = userBands.length > 1 && (
            <Select
              value={selectedBandId || ""}
              onValueChange={id=>{
                if(uiV2Class && profileId) rememberBand(profileId,id);
                setSelectedBandId(id);
              }}
            >
              <SelectTrigger aria-label="Select band" className="w-full sm:w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {userBands.map((band) => (
                  <SelectItem key={band.band_id} value={band.band_id}>
                    {band.bands.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
  const squad = uiV2Class && <BandSquad key={profileId+":"+selectedBand.id}
    bandId={selectedBand.id} profileId={profileId} canRecruit={canInviteMembers}
    members={rosterSnapshot?.profileId === profileId && rosterSnapshot?.bandId === selectedBand.id ? rosterSnapshot.members : null}
    loading={!rosterError} retry={()=>void loadBandDetails(selectedBand.id)} />;
  const hubActions = [
    ...(canInviteMembers ? [{
      label: "Invite member",
      path: "/band/members",
      icon: Plus,
      variant: "outline" as const,
    }] : []),
    {
      label: "Schedule rehearsal",
      path: "/band/rehearsals",
      icon: Mic2,
      variant: "outline" as const,
    },
    {
      label: "Prepare gig",
      path: "/band/gigs",
      icon: Zap,
      variant: "secondary" as const,
    },
  ];

  return (
    <HubLayout className={uiV2Class}
      title={bandTitle}
      description={`${selectedBand.genre || "Genre unset"} • ${selectedBand.is_solo_artist ? "Solo Artist" : "Band"}`}
      icon={Music}
      overviewPath="/band"
      navigation={bandHubNavigation}
      actions={hubActions}
      breadcrumbs={[{ label: "Band", path: "/band" }, { label: bandTitle }]}
      status={uiV2Class ? <BandHighlights band={selectedBand} title={bandTitle}>{selector}</BandHighlights> :
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 to-card p-4">
          <Avatar className="h-16 w-16 shrink-0 border-2 border-primary/20">
            <AvatarImage src={selectedBand.logo_url} alt={selectedBand.name} />
            <AvatarFallback className="bg-primary/10 text-primary">
              {selectedBand.name?.charAt(0)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="break-words text-lg font-semibold">{bandTitle}</p>
            <p className="text-sm text-muted-foreground">
              {metrics.members === "Unavailable" ? "Roster unavailable" : `${metrics.members} active members`} •{" "}
              {selectedBand.status}
            </p>
          </div>
          {selector}
        </div>
      }
    >
      {!uiV2Class && <BandLiveWorkflowNav current="band" />}
      <div className={uiV2Class ? "space-y-2" : "mb-6 space-y-4"}>
        {creatingBandPromo && (
          <Card className="border-primary/30 bg-primary/5">
            <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Star className="h-4 w-4 text-primary" />Create a band promo</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">Use your selected band's real logo, genre and current stats in a branded Share Studio card.</p>
              <Button size="sm" onClick={() => {
                const params = new URLSearchParams(location.search);
                params.delete("shareCreate");
                navigate({ pathname: location.pathname, search: params.toString() ? `?${params.toString()}` : "" }, { replace: true });
                navigate(`/band/${selectedBand.id}?shareCreate=band`);
              }}>Create promo</Button>
            </CardContent>
          </Card>
        )}
        {/* Status Banner for Hiatus */}
        <BandStatusBanner
          status={selectedBand.status}
          hiatusStartedAt={selectedBand.hiatus_started_at}
          hiatusEndsAt={selectedBand.hiatus_ends_at}
          hiatusReason={selectedBand.hiatus_reason}
          isLeader={isLeader}
          onReactivate={handleReactivate}
        />
      </div>

      <Tabs
        value={activeSection}
        onValueChange={selectSection}
        className={uiV2Class ? "space-y-2" : "space-y-6"}
      >
        {uiV2Class ? <TabsList aria-label="Band sections" className="flex h-auto flex-wrap justify-start">
          {["overview","members","chemistry","repertoire","finances","fame","history","chat","earnings","settings"].map(section=>
            <TabsTrigger className="capitalize" key={section} value={section}>{section}</TabsTrigger>)}
        </TabsList> : <SummaryTabsList label="Band sections" className="grid-cols-2 lg:grid-cols-3">
          <SummaryTab tab="overview" title="Overview" icon={LayoutDashboard} description="Band at a glance" />
          <SummaryTab tab="chat" title="Chat" icon={MessageSquare} description="Talk to your bandmates" />
          <SummaryTab tab="earnings" title="Earnings" icon={DollarSign} description="Income and payouts" />
        </SummaryTabsList>}

        <TabsContent value="overview" className="space-y-4">
          {uiV2Class ? squad : <section aria-label="Band management overview" className="space-y-2">
            <h2 className="text-lg font-semibold">Manage your band</h2>
            <OverviewGrid>
              <OverviewPanel title="Members & roles" icon={Users} onClick={() => selectSection("members")} value={metrics.members} description={metrics.memberDescription} />
              <OverviewPanel title="Fame & fans" icon={Star} onClick={() => selectSection("fame")} value={metrics.fame} description={metrics.weeklyFans} />
              <OverviewPanel title="Repertoire" icon={Library} onClick={() => selectSection("repertoire")} description="Songs and performance readiness" />
              <OverviewPanel title="Finances" icon={DollarSign} onClick={() => selectSection("finances")} value={metrics.balance} description="Recorded band balance" />
              <OverviewPanel title="Chemistry" icon={Zap} onClick={() => selectSection("chemistry")} value={metrics.chemistry} description="Recorded chemistry level" />
              <OverviewPanel title="Live performances" icon={Mic2} to="/band/gigs" value={metrics.performances} description="Recorded performance count · view gigs" />
              <OverviewPanel title="Tours" icon={Calendar} to="/band/tours" description="Plan and manage touring" />
              <OverviewPanel title="Equipment & crew" icon={Package} to="/stage-equipment" description="Production equipment and stage setup" />
              <OverviewPanel title="Settings & management" icon={Settings} onClick={() => selectSection("settings")} description="Band configuration" />
            </OverviewGrid>
          </section>}
          <BandOverview
            bandId={selectedBand.id}
            isLeader={isLeader}
            logoUrl={selectedBand.logo_url}
            soundDescription={selectedBand.sound_description}
            bandName={selectedBand.name}
            onBandUpdate={() => loadBandDetails(selectedBand.id)}
          />
        </TabsContent>

        <TabsContent value="fame" className="space-y-4">
          <FameFansOverview bandId={selectedBand.id} />
        </TabsContent>

        <TabsContent value="members" className="space-y-4">
          <BandInvitations onMembershipChanged={loadUserBands} highlightedBandId={recruitedBandId} />

          {/* Pending Applications (Leader only) */}
          {isLeader && selectedBand.status === "active" && (
            <BandApplicationsList
              bandId={selectedBand.id}
              onMemberAdded={() => {
                void loadBandMembers(selectedBand.id);
                setRosterVersion((version) => version + 1);
              }}
            />
          )}

          {squad}
          <BandRosterTab key={`${selectedBand.id}:${rosterVersion}`} bandId={selectedBand.id} />

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Band Members</CardTitle>
                  <CardDescription>
                    {members.length} of {selectedBand.max_members} members
                  </CardDescription>
                </div>
                {(canInviteMembers || (isLeader && selectedBand.status === "active")) && (
                  <div className="flex flex-wrap gap-2">
                    {canInviteMembers && (
                      <InviteFriendToBand
                        key={selectedBand.id}
                        bandId={selectedBand.id}
                        bandName={selectedBand.name}
                        currentUserId={profileId!}
                        currentAccountId={userId}
                      />
                    )}
                    {isLeader && selectedBand.status === "active" && (
                      <AddTouringMember
                        bandId={selectedBand.id}
                        onAdded={() => loadBandMembers(selectedBand.id)}
                      />
                    )}
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {members.map((member) => (
                <BandMemberCard
                  key={member.id}
                  member={member}
                  isLeader={member.role === "leader"}
                  canManage={isLeader && selectedBand.status === "active"}
                  onRemove={
                    isLeader &&
                    member.role !== "leader" &&
                    selectedBand.status === "active"
                      ? () => handleRemoveMember(member.id)
                      : undefined
                  }
                />
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="repertoire" className="space-y-4">
          <BandRepertoireTab
            bandId={selectedBand.id}
            bandName={selectedBand.name}
          />
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <GigHistoryTab bandId={selectedBand.id} />
        </TabsContent>

        <TabsContent value="chat" className="space-y-4">
          <BandChat bandId={selectedBand.id} />
        </TabsContent>

        <TabsContent value="earnings" className="space-y-4">
          <BandEarnings bandId={selectedBand.id} isLeader={isLeader} />
        </TabsContent>

        <TabsContent value="finances" className="space-y-4">
          <BandFinancesTab bandId={selectedBand.id} />
        </TabsContent>

        <TabsContent value="chemistry" className="space-y-4">
          <ChemistryDisplay bandId={selectedBand.id} />
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          <BandSettingsTab
            bandId={selectedBand.id}
            isLeader={isLeader}
            bandStatus={selectedBand.status}
            isSoloArtist={selectedBand.is_solo_artist}
            isRecruiting={selectedBand.is_recruiting}
            allowApplications={selectedBand.allow_applications ?? true}
            primaryGenre={selectedBand.primary_genre}
            secondaryGenres={selectedBand.secondary_genres}
            genreLastChangedAt={selectedBand.genre_last_changed_at}
            onBandUpdate={loadUserBands}
          />
        </TabsContent>
      </Tabs>
      {uiV2Class && <BandLiveWorkflowNav current="band" />}
    </HubLayout>
  );
}
