import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { useState } from "react";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { useAwards, type AwardShow, type AwardNomination, type AwardWin } from "@/hooks/useAwards";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Trophy, Star, Vote, Calendar, MapPin, Users, Sparkles, Crown, Medal, Shirt, Music, ThumbsUp, PartyPopper, Mail } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { format } from "date-fns";
import { useGameCalendar } from "@/hooks/useGameCalendar";
import { isLifetimeAchievementCategory, isLifetimeAchievementYear } from "@/lib/api/awards";
import { cn } from "@/lib/utils";
import { AwardCeremonyExperience } from "@/components/awards/AwardCeremonyExperience";
import { Input } from "@/components/ui/input";
import { useNominatableBands } from "@/hooks/useAwardInvites";


const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  upcoming: { label: "Upcoming", variant: "outline" },
  nominations_open: { label: "Nominations Open", variant: "default" },
  voting_open: { label: "Voting Open", variant: "default" },
  live: { label: "Live Now", variant: "destructive" },
  completed: { label: "Completed", variant: "secondary" },
};

export default function Awards() {
  const [sectionTab, setSectionTab] = useSectionTab("active", ["active", "wins", "history"]);
  const { profileId } = useActiveProfile();
  const { profile } = useGameData();

  // Fetch the user's primary band
  const { data: userBand } = useQuery({
    queryKey: ["user-primary-band", profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const { data } = await supabase
        .from("bands")
        .select("id, name, fame, status")
        .eq("leader_id", profileId)
        .eq("status", "active")
        .maybeSingle();
      return data;
    },
    enabled: !!profileId,
  });

  const { data: calendar } = useGameCalendar();
  const currentGameYear = calendar?.gameYear ?? new Date().getFullYear();

  const [showCeremonyDialog, setShowCeremonyDialog] = useState(false);
  const {
    shows, showsLoading, nominations, wins, invites,
    fetchShowNominations, fetchVoteCountForShow,
    submitNomination, castVote, attendRedCarpet, attendRedCarpetAsync, respondToInvite,
    isSubmitting, isVoting, isAttending, isRespondingInvite,
  } = useAwards(profileId ?? undefined, userBand?.id, showCeremonyDialog);

  const [selectedShow, setSelectedShow] = useState<AwardShow | null>(null);
  const [showVotingDialog, setShowVotingDialog] = useState(false);
  const [showRedCarpetDialog, setShowRedCarpetDialog] = useState(false);
  const [showNominateDialog, setShowNominateDialog] = useState(false);
  const [outfitChoice, setOutfitChoice] = useState("standard");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [voteAs, setVoteAs] = useState<"player" | "band">("player");
  const [bandSearch, setBandSearch] = useState("");
  const [nomineeBand, setNomineeBand] = useState<{ id: string; name: string; fame: number | null; genre: string | null } | null>(null);
  const { data: nominatableBands = [], isLoading: bandsLoading } = useNominatableBands(bandSearch);


  // Fetch nominations when a show is selected for voting
  const { data: showNominations = [], isLoading: nominationsLoading } = useQuery({
    queryKey: ["award-show-nominations", selectedShow?.id],
    queryFn: () => fetchShowNominations(selectedShow!.id),
    enabled: !!selectedShow?.id && showVotingDialog,
  });

  const { data: voteCount = 0 } = useQuery({
    queryKey: ["award-show-vote-count", selectedShow?.id, profileId],
    queryFn: () => fetchVoteCountForShow(selectedShow!.id),
    enabled: !!selectedShow?.id && !!profileId && showVotingDialog,
  });

  // The red carpet grants fame once per character and show. Check the
  // receipt so a returning attendee can continue the ceremony without
  // attempting a duplicate reward.
  const { data: hasRedCarpetAttendance = false, isLoading: redCarpetLoading } = useQuery({
    queryKey: ["award-red-carpet", selectedShow?.id, profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("award_red_carpet_events")
        .select("id")
        .eq("award_show_id", selectedShow!.id)
        .eq("participant_id", profileId!)
        .maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },
    enabled: Boolean(selectedShow?.id && profileId && showCeremonyDialog),
  });

  const ceremonyShow = shows.find((show) => show.id === selectedShow?.id) ?? selectedShow;
  const activeShows = shows.filter(s => s.status !== 'completed');
  const completedShows = shows.filter(s => s.status === 'completed');
  const revealedWins = wins.filter((win) => shows.find((show) => show.id === win.award_show_id)?.status === 'completed');

  // Published winners are public, but only for shows whose DB status is
  // completed. Never reveal the admin-only preview or an unfinalised ballot.
  const completedShowIds = completedShows.map((show) => show.id).sort();
  const {
    data: publishedResults = [],
    isLoading: resultsLoading,
    isError: resultsError,
  } = useQuery({
    queryKey: ["award-published-results", completedShowIds.join(",")],
    enabled: completedShowIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("award_wins")
        .select("id, award_show_id, category_name, winner_name, band_id, fame_boost, prize_money, won_at")
        .in("award_show_id", completedShowIds)
        .order("category_name", { ascending: true });
      if (error) throw error;
      return (data || []) as Pick<AwardWin, "id" | "award_show_id" | "category_name" | "winner_name" | "band_id" | "fame_boost" | "prize_money" | "won_at">[];
    },
  });

  // Performers must come from actual confirmed award bookings; do not invent
  // headliners or interludes in the default ceremony timeline.
  const { data: bookedPerformances = [], isError: performancesError } = useQuery({
    queryKey: ["award-performance-bookings", selectedShow?.id],
    enabled: Boolean(selectedShow?.id && showCeremonyDialog),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("award_performance_bookings")
        .select("id, slot_label, stage, bands(name)")
        .eq("award_show_id", selectedShow!.id)
        .eq("status", "confirmed");
      if (error) throw error;
      return (data || []).map((entry: any) => ({
        id: entry.id as string,
        slot_label: entry.slot_label as string,
        stage: entry.stage as string | null,
        band_name: entry.bands?.name as string | undefined,
      }));
    },
  });

  const handleVote = (nominationId: string) => {
    if (!selectedShow) return;
    const voterId = voteAs === "player" ? profileId : userBand?.id;
    if (!voterId) return;
    castVote({ nomination_id: nominationId, show_id: selectedShow.id, voter_type: voteAs, voter_id: voterId });
  };

  const handleRedCarpet = async () => {
    if (!selectedShow) return;
    try {
      await attendRedCarpetAsync({
        award_show_id: selectedShow.id,
        outfit_choice: outfitChoice,
        participant_type: "user",
      });
      setShowRedCarpetDialog(false);
    } catch {
      // Keep the dialog open so the player can retry after an RPC failure.
    }
  };

  if (showsLoading) {
    return (
      <div className="container mx-auto p-6 space-y-6">
        <Skeleton className="h-12 w-64" />
        {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-64" />)}
      </div>
    );
  }

  return (
    <FMPageScaffold
      className={uiV2Class}
      title="Music Awards"
      subtitle="Compete for glory at the world's biggest music ceremonies"
      icon={Trophy}
      backTo="/hub/band-live"
      backLabel="Back to Band & Live"
    >


      {uiV2Class && <CareerFinanceHeader title="Awards & honours" scene="award" description="Browse ceremonies, review published wins and follow your musical achievements." metrics={[{label:"Active shows",value:activeShows.length},{label:"Revealed wins",value:revealedWins.length},{label:"Past shows",value:completedShows.length}]} links={[{label:"Achievements",to:"/career/achievements"},{label:"Career history",to:"/career/history"}]} />}
      {/* Player wins summary */}
      {invites.length > 0 && (
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Mail className="h-4 w-4" />
              Award Show Invitations ({invites.filter((invite) => invite.response_status === "pending").length} pending)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {invites.slice(0, 6).map((invite) => {
              const show = shows.find((entry) => entry.id === invite.award_show_id);
              const anyInvite = invite as any;
              return (
              <div key={invite.id} className="flex items-center justify-between border rounded-md p-2">
                <div>
                  <p className="text-sm font-medium capitalize">
                    {invite.invite_type.replace("_", " ")} · {show?.show_name || "Award show"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[anyInvite.slot_label, anyInvite.stage, invite.category_name].filter(Boolean).join(" · ") || "General ceremony invite"}
                    {Number(anyInvite.performance_fee || 0) > 0 ? ` · $${Number(anyInvite.performance_fee).toLocaleString()} fee` : ""}
                  </p>
                </div>

                {invite.response_status === "pending" ? (
                  <div className="flex gap-1">
                    <Button size="sm" onClick={() => respondToInvite({ invite_id: invite.id, response_status: "accepted" })} disabled={isRespondingInvite}>Accept</Button>
                    <Button size="sm" variant="outline" onClick={() => respondToInvite({ invite_id: invite.id, response_status: "declined" })} disabled={isRespondingInvite}>Decline</Button>
                  </div>
                ) : (
                  <Badge variant="secondary">{invite.response_status}</Badge>
                )}
              </div>
              );
            })}

          </CardContent>
        </Card>
      )}

      {revealedWins.length > 0 && (
          <Card className="bg-gradient-to-r from-amber-500/10 to-yellow-500/10 border-amber-500/20">
            <CardContent className="flex items-center gap-4 p-4">
              <Crown className="h-8 w-8 text-amber-400" />
              <div>
                <p className="font-semibold">{revealedWins.length} Award{revealedWins.length !== 1 ? 's' : ''} Won</p>
                <p className="text-sm text-muted-foreground">
                  Total fame earned: +{revealedWins.reduce((s, w) => s + (w.fame_boost || 0), 0).toLocaleString()}
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      {/* end header section */}

      <Tabs value={sectionTab} onValueChange={setSectionTab} className="space-y-3">
        <SummaryTabsList label="Awards sections" className="grid-cols-2 lg:grid-cols-3">
          <SummaryTab tab="active" title="Active" icon={Star} value={activeShows.length} description="Shows open now" />
          <SummaryTab tab="wins" title="My wins" icon={Trophy} value={revealedWins.length} description="Awards you have won" />
          <SummaryTab tab="history" title="Past" icon={Calendar} value={completedShows.length} description="Finished ceremonies" />
        </SummaryTabsList>

        {/* Active Shows */}
        <TabsContent value="active" className={uiV2Class ? "space-y-3 mt-3" : "space-y-6 mt-6"}>
          {activeShows.length === 0 ? (
            <Card className="bg-muted/50">
              <CardContent className="p-8 text-center text-muted-foreground">
                <Trophy className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No active award shows right now. Check back soon!</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {activeShows.map((show) => (
                <AwardShowCard
                  key={show.id}
                  show={show}
                  hasNomination={nominations.some(n => n.award_show_id === show.id)}
                  hasWin={false}
                  onVote={() => { setSelectedShow(show); setShowVotingDialog(true); }}
                  onRedCarpet={() => { setSelectedShow(show); setShowRedCarpetDialog(true); }}
                  onNominate={() => {
                    setSelectedShow(show);
                    setSelectedCategory("");
                    setBandSearch("");
                    setNomineeBand(userBand ? { id: userBand.id, name: userBand.name, fame: userBand.fame ?? 0, genre: (userBand as any).genre ?? null } : null);
                    setShowNominateDialog(true);
                  }}
                  onAttendCeremony={() => {
                    setSelectedShow(show);
                    setShowCeremonyDialog(true);
                  }}
                  canNominate={show.status === 'nominations_open'}

                  canVote={show.status === 'voting_open'}
                  canAttend={show.status === 'live'}
                  isSubmitting={isSubmitting}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* My Wins */}
        <TabsContent value="wins" className="space-y-4 mt-6">
          {revealedWins.length === 0 ? (
            <Card className="bg-muted/50">
              <CardContent className="p-8 text-center text-muted-foreground">
                <Medal className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No awards won yet. Get nominated and compete to earn trophies!</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {revealedWins.map((win) => {
                const show = shows.find(s => s.id === win.award_show_id);
                return (
                  <Card key={win.id} className="bg-gradient-to-br from-amber-500/5 to-yellow-500/5 border-amber-500/20">
                    <CardContent className={uiV2Class ? "p-3 space-y-1" : "p-4 space-y-2"}>
                      <div className="flex items-center gap-2">
                        <Trophy className="h-5 w-5 text-amber-500" />
                        <span className="font-semibold">{win.category_name}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{show?.show_name || "Award Show"}</p>
                      <div className="flex gap-4 text-sm">
                        <span className="text-amber-500">+{win.fame_boost} fame</span>
                        {win.prize_money > 0 && <span className="text-green-500">${win.prize_money.toLocaleString()}</span>}
                      </div>
                      <p className="text-xs text-muted-foreground">{format(new Date(win.won_at), "PPP")}</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* History */}
        <TabsContent value="history" className="space-y-4 mt-6">
          {completedShows.length === 0 ? (
            <Card className="bg-muted/50">
              <CardContent className="p-8 text-center text-muted-foreground">
                <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No completed award shows yet.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {completedShows.map(show => {
                const winners = publishedResults.filter((win) => win.award_show_id === show.id);
                return (
                  <div key={show.id} className="space-y-3">
                    <AwardShowCard show={show} compact />
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                          <Trophy className="h-4 w-4 text-amber-500" /> Official published results
                        </CardTitle>
                        <CardDescription>Winners recorded by the awards settlement system.</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <PublishedAwardResults winners={winners} loading={resultsLoading} failed={resultsError} />
                        <Button variant="outline" onClick={() => { setSelectedShow(show); setShowCeremonyDialog(true); }}>
                          View ceremony results
                        </Button>
                      </CardContent>
                    </Card>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Voting Dialog */}
      <Dialog open={showVotingDialog} onOpenChange={setShowVotingDialog}>
        <DialogContent className="max-w-lg max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Vote className="h-5 w-5" />
              Vote - {selectedShow?.show_name}
            </DialogTitle>
          <DialogDescription>
              Cast your votes for nominees. You have {Math.max(0, 3 - voteCount)} votes remaining.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Vote as</p>
            <Select value={voteAs} onValueChange={(value: "player" | "band") => setVoteAs(value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="player">Player</SelectItem>
                <SelectItem value="band" disabled={!userBand}>Band</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <ScrollArea className="max-h-[50vh]">
            <div className="space-y-3 pr-4">
              {nominationsLoading ? (
                [...Array(3)].map((_, i) => <Skeleton key={i} className="h-16" />)
              ) : showNominations.length === 0 ? (
                <p className="text-muted-foreground text-center py-4">No nominations yet for this show.</p>
              ) : (
                showNominations.map((nom) => (
                  <div key={nom.id} className="flex items-center justify-between p-3 rounded-lg border">
                    <div>
                      <p className="font-medium">{nom.nominee_name}</p>
                      <p className="text-xs text-muted-foreground">{nom.category_name}</p>
                      <div className="flex items-center gap-1 text-xs mt-1">
                        <ThumbsUp className="h-3 w-3" />
                        <span>{nom.vote_count} votes</span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleVote(nom.id)}
                      disabled={isVoting || voteCount >= 3}
                    >
                      <Vote className="h-4 w-4 mr-1" />
                      Vote
                    </Button>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Red Carpet Dialog */}
      <Dialog open={showRedCarpetDialog} onOpenChange={setShowRedCarpetDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" />
              Red Carpet - {selectedShow?.show_name}
            </DialogTitle>
            <DialogDescription>
              Choose your outfit for the red carpet appearance
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Select value={outfitChoice} onValueChange={setOutfitChoice}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">
                  <div className="flex items-center gap-2">
                    <Shirt className="h-4 w-4" />
                    Standard Outfit (+25 fame)
                  </div>
                </SelectItem>
                <SelectItem value="designer">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4" />
                    Designer Outfit (+50 fame)
                  </div>
                </SelectItem>
                <SelectItem value="custom">
                  <div className="flex items-center gap-2">
                    <Crown className="h-4 w-4" />
                    Custom Couture (+75 fame)
                  </div>
                </SelectItem>
              </SelectContent>
           </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRedCarpetDialog(false)}>Cancel</Button>
            <Button onClick={handleRedCarpet} disabled={isAttending}>
              <Sparkles className="h-4 w-4 mr-2" />
              Walk the Red Carpet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nomination Dialog */}
      <Dialog open={showNominateDialog} onOpenChange={setShowNominateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Medal className="h-5 w-5" />
              Nominate - {selectedShow?.show_name}
            </DialogTitle>
            <DialogDescription>
              Pick a category and nominate any band in the world — including your own
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Select a category" />
              </SelectTrigger>
              <SelectContent>
                {((selectedShow?.categories as any[]) || []).map((cat: any, i: number) => {
                  const categoryName = String(cat.name || `Category ${i + 1}`);
                  const lifetimeOnly = isLifetimeAchievementCategory(categoryName);
                  const disabled = lifetimeOnly && !isLifetimeAchievementYear(selectedShow?.year ?? currentGameYear);
                  return (
                    <SelectItem key={i} value={categoryName} disabled={disabled}>
                      {categoryName}
                      {disabled ? " (available every 4 in-game years)" : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {selectedCategory && isLifetimeAchievementCategory(selectedCategory) && !isLifetimeAchievementYear(selectedShow?.year ?? currentGameYear) && (
              <p className="text-xs text-destructive">Lifetime Achievement can only be nominated every 4 in-game years.</p>
            )}

            <div className="space-y-2">
              <Input
                value={bandSearch}
                onChange={(event) => setBandSearch(event.target.value)}
                placeholder="Search bands by name…"
              />
              {userBand && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setNomineeBand({ id: userBand.id, name: userBand.name, fame: userBand.fame ?? 0, genre: (userBand as any).genre ?? null })}
                >
                  Nominate my band ({userBand.name})
                </Button>
              )}
              <ScrollArea className="h-48 rounded-md border">
                <div className="divide-y">
                  {bandsLoading && <p className="p-3 text-xs text-muted-foreground">Loading bands…</p>}
                  {!bandsLoading && nominatableBands.length === 0 && (
                    <p className="p-3 text-xs text-muted-foreground">No bands matched that search.</p>
                  )}
                  {nominatableBands.map((band) => (
                    <button
                      key={band.id}
                      type="button"
                      onClick={() => setNomineeBand({ id: band.id, name: band.name, fame: band.fame ?? 0, genre: band.genre })}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-muted/60",
                        nomineeBand?.id === band.id && "bg-primary/10",
                      )}
                    >
                      <span className="font-medium">{band.name}</span>
                      <span className="text-muted-foreground">
                        {band.genre || "Unknown"} · {Number(band.fame ?? 0).toLocaleString()} fame
                      </span>
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {nomineeBand && (
              <div className="p-3 rounded-lg bg-muted/50 space-y-1">
                <p className="text-sm font-medium">Nominating: {nomineeBand.name}</p>
                <p className="text-xs text-muted-foreground">
                  Fame: {Number(nomineeBand.fame ?? 0).toLocaleString()} | Genre: {nomineeBand.genre || "Unknown"}
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNominateDialog(false)}>Cancel</Button>
            <Button
              onClick={() => {
                if (!nomineeBand || !profileId || !selectedCategory || !selectedShow) return;
                submitNomination({
                  award_show_id: selectedShow.id,
                  category_name: selectedCategory,
                  nominee_type: "band",
                  nominee_id: nomineeBand.id,
                  nominee_name: nomineeBand.name,
                  band_id: nomineeBand.id,
                  submission_data: { nomination_source: "player_submission" },
                });
                setShowNominateDialog(false);
              }}
              disabled={
                isSubmitting ||
                !selectedCategory ||
                !nomineeBand ||
                (isLifetimeAchievementCategory(selectedCategory) && !isLifetimeAchievementYear(selectedShow?.year ?? currentGameYear))
              }
            >
              <Trophy className="h-4 w-4 mr-2" />
              Submit Nomination
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ceremony Experience Dialog */}
      <Dialog open={showCeremonyDialog} onOpenChange={setShowCeremonyDialog}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PartyPopper className="h-5 w-5 text-amber-500" />
              {ceremonyShow?.show_name} — Ceremony
            </DialogTitle>
          </DialogHeader>
          {ceremonyShow?.status === "completed" && (
            <PublishedAwardResults
              winners={publishedResults.filter((win) => win.award_show_id === ceremonyShow.id)}
              loading={resultsLoading}
              failed={resultsError}
            />
          )}
          {selectedShow && ceremonyShow?.status !== "completed" && (redCarpetLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : (
            <AwardCeremonyExperience
              key={selectedShow.id}
              show={selectedShow}
              confirmedPerformances={bookedPerformances}
              performancesLoadingFailed={performancesError}
              redCarpetAttended={hasRedCarpetAttendance}
              hasNomination={nominations.some(n => n.award_show_id === selectedShow.id)}
              onAttendRedCarpet={(outfit) =>
                attendRedCarpetAsync({
                  award_show_id: selectedShow.id,
                  outfit_choice: outfit,
                  participant_type: "user",
                })
              }
              isAttending={isAttending}
              redCarpetLoading={redCarpetLoading}
              currentGameYear={currentGameYear}
            />
          ))}
        </DialogContent>
      </Dialog>
    </FMPageScaffold>
  );
}

type PublishedAwardResult = Pick<AwardWin, "id" | "category_name" | "winner_name" | "fame_boost" | "prize_money">;

function PublishedAwardResults({ winners, loading, failed }: {
  winners: PublishedAwardResult[];
  loading: boolean;
  failed: boolean;
}) {
  if (loading) return <p role="status" className="text-sm text-muted-foreground">Loading official results…</p>;
  if (failed) return <p role="alert" className="text-sm text-destructive">Results could not be loaded. Please retry.</p>;
  if (winners.length === 0) return <p className="text-sm text-muted-foreground">No prizes were issued for this ceremony.</p>;

  return (
    <div className="space-y-2">
      {winners.map((win) => (
        <div key={win.id} className="flex items-start justify-between gap-3 rounded border p-3">
          <div>
            <p className="font-medium">{win.category_name}</p>
            <p className="text-sm">{win.winner_name}</p>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            <p>+{win.fame_boost.toLocaleString()} fame</p>
            {win.prize_money > 0 && <p>${win.prize_money.toLocaleString()} prize</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Award Show Card Component ---

interface AwardShowCardProps {
  show: AwardShow;
  hasNomination?: boolean;
  hasWin?: boolean;
  onVote?: () => void;
  onRedCarpet?: () => void;
  onNominate?: () => void;
  onAttendCeremony?: () => void;
  canNominate?: boolean;
  canVote?: boolean;
  canAttend?: boolean;
  isSubmitting?: boolean;
  compact?: boolean;
}

function AwardShowCard({
  show, hasNomination, hasWin, onVote, onRedCarpet, onNominate, onAttendCeremony,
  canNominate, canVote, canAttend, isSubmitting, compact,
}: AwardShowCardProps) {
  const categories = (show.categories as any[]) || [];
  const config = statusConfig[show.status] || statusConfig.upcoming;
  const ceremonyDate = show.ceremony_date ? new Date(show.ceremony_date) : null;

  return (
    <Card className={cn(
      "flex flex-col",
      hasWin && "border-amber-500/30 bg-amber-500/5",
    )}>
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Badge variant={config.variant}>{config.label}</Badge>
          <div className="flex items-center gap-1">
            {Array.from({ length: show.prestige_level }, (_, i) => (
              <Star key={i} className="h-3 w-3 text-amber-400 fill-amber-400" />
            ))}
          </div>
        </div>
        <div>
          <CardTitle className="text-xl break-words">{show.show_name}</CardTitle>
          {show.overview && <CardDescription className="mt-1 line-clamp-2">{show.overview}</CardDescription>}
        </div>
        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
          {show.district && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {show.district}
            </span>
          )}
          {ceremonyDate && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {format(ceremonyDate, "MMM d, yyyy")}
            </span>
          )}
          {show.broadcast_partners?.length > 0 && (
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {show.broadcast_partners.join(" • ")}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-4">
        {/* Categories */}
        <div className="flex flex-wrap gap-1.5">
          {categories.slice(0, compact ? 3 : 6).map((cat: any, i: number) => (
            <Badge key={i} variant="secondary" className="text-xs">
              {cat.name}
            </Badge>
          ))}
          {categories.length > (compact ? 3 : 6) && (
            <Badge variant="outline" className="text-xs">+{categories.length - (compact ? 3 : 6)} more</Badge>
          )}
        </div>

        {/* Rewards */}
        {!compact && (
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="p-2 rounded bg-muted/50">
              <p className="text-xs text-muted-foreground">Attendance</p>
              <p className="font-semibold text-amber-500">+{show.attendance_fame_boost} fame</p>
            </div>
            <div className="p-2 rounded bg-muted/50">
              <p className="text-xs text-muted-foreground">Winner</p>
              <p className="font-semibold text-amber-500">+{show.winner_fame_boost} fame</p>
              {show.winner_prize_money > 0 && (
                <p className="text-xs text-green-500">${show.winner_prize_money.toLocaleString()}</p>
              )}
            </div>
          </div>
        )}

        {/* Status badges */}
        {(hasNomination || hasWin) && (
          <div className="flex gap-2">
            {hasNomination && <Badge variant="outline" className="gap-1"><Music className="h-3 w-3" />Nominated</Badge>}
            {hasWin && <Badge className="gap-1 bg-amber-500"><Trophy className="h-3 w-3" />Winner</Badge>}
          </div>
        )}

        {/* Action buttons */}
        {!compact && (
          <div className="flex gap-2 flex-wrap pt-2">
            {canNominate && (
              <Button size="sm" onClick={onNominate} disabled={isSubmitting || hasNomination}>
                <Music className="h-4 w-4 mr-1" />
                {hasNomination ? "Nominated" : "Nominate Band"}
              </Button>
            )}
            {canVote && (
              <Button size="sm" variant="secondary" onClick={onVote}>
                <Vote className="h-4 w-4 mr-1" />
                Vote
              </Button>
            )}
            {canAttend && (
              <Button size="sm" variant="outline" onClick={onRedCarpet}>
                <Sparkles className="h-4 w-4 mr-1" />
                Red Carpet
              </Button>
            )}
            {canAttend && onAttendCeremony && (
              <Button size="sm" variant="secondary" onClick={onAttendCeremony}>
                <PartyPopper className="h-4 w-4 mr-1" />
                Ceremony
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
