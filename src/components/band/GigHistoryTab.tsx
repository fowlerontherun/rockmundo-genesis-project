import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { ArtworkFrame } from "@/components/game-art/GameArtwork";
import { knownGigNumber, summarizeGigRatings } from "@/components/gig/livePresentation";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar, DollarSign, Users, Star, TrendingUp, Sparkles, Play, FastForward, Music, Award } from "lucide-react";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import { GigOutcomeReport } from "@/components/gig/GigOutcomeReport";
import { CompletedGigStageViewer } from "@/features/gig-experience/viewer/CompletedGigStageViewer";
import { useBandGearEffects } from "@/hooks/useBandGearEffects";
import type { Database } from "@/lib/supabase-types";
import { buildGearOutcomeNarrative } from "@/utils/gigNarrative";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

interface GigHistoryTabProps {
  bandId: string;
}

type GigOutcomeRow = Database['public']['Tables']['gig_outcomes']['Row'];
type GigRow = Database['public']['Tables']['gigs']['Row'];
type VenueRow = Database['public']['Tables']['venues']['Row'];
type SetlistRow = Database['public']['Tables']['setlists']['Row'];
type GigSongPerformanceRow = Database['public']['Tables']['gig_song_performances']['Row'] & {
  songs: Pick<Database['public']['Tables']['songs']['Row'], 'title' | 'genre' | 'duration_seconds'> | null;
  setlist_position: number;
  song_quality_contribution: number;
  rehearsal_contribution: number;
  chemistry_contribution: number;
  equipment_contribution: number;
  crew_contribution: number;
  member_skills_contribution: number;
  crowd_response: string;
  performance_score: number;
};


type GigHistoryOutcome = GigOutcomeRow & {
  gigs: (GigRow & {
    venues: Pick<VenueRow, 'name' | 'capacity' | 'location'> | null;
    setlists: Pick<SetlistRow, 'name'> | null;
  }) | null;
};

type GigOutcomeWithDetails = GigHistoryOutcome & {
  gig_song_performances: GigSongPerformanceRow[];
  breakdown_data: {
    equipment_quality: number;
    crew_skill: number;
    band_chemistry: number;
    member_skills: number;
    merch_items_sold: number;
  };
  chemistry_impact: number;
  equipment_wear_cost: number;
  merch_sales: number;
  crew_costs: number;
  gear_effects?: import("@/utils/gearModifiers").GearModifierEffects;
};
export const GigHistoryTab = ({ bandId }: GigHistoryTabProps) => {
  const [selectedOutcome, setSelectedOutcome] = useState<GigOutcomeWithDetails | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [reviewGigId, setReviewGigId] = useState<string | null>(null);
  const [showReviewChoice, setShowReviewChoice] = useState(false);
  const [pendingOutcome, setPendingOutcome] = useState<GigHistoryOutcome | null>(null);
  const [showStageViewer, setShowStageViewer] = useState(false);
  const { data: selectedGearData } = useBandGearEffects(selectedOutcome?.gigs?.band_id ?? bandId, {
    enabled: showReport && Boolean(selectedOutcome?.gigs?.band_id ?? bandId),
  });

  const selectedBandGearEffects = selectedGearData?.gearEffects;

  const gearNarrative = useMemo(() => {
    if (!selectedOutcome) return null;

    return buildGearOutcomeNarrative({
      outcome: selectedOutcome,
      gearEffects: selectedBandGearEffects ?? (selectedOutcome as any).gear_effects,
      setlistLength: selectedOutcome.gig_song_performances?.length ?? 0,
    });
  }, [selectedBandGearEffects, selectedOutcome]);

  const { data: gigHistory = [], isLoading, error } = useQuery<GigHistoryOutcome[]>({
    queryKey: ['gig-history', bandId],
    queryFn: async () => {
      // First get all gig IDs for this band
      const { data: bandGigs, error: gigsError } = await supabase
        .from('gigs')
        .select('id')
        .eq('band_id', bandId);

      if (gigsError) {
        console.error('Error fetching band gigs:', gigsError);
        throw gigsError;
      }

      if (!bandGigs || bandGigs.length === 0) {
        return [];
      }

      const gigIds = bandGigs.map(g => g.id);

      // Then get gig outcomes for those gigs
      const { data, error } = await supabase
        .from('gig_outcomes')
        .select(`
          *,
          gigs!gig_outcomes_gig_id_fkey(
            *,
            venues:venues!gigs_venue_id_fkey(name, capacity, location),
            setlists(name)
          )
        `)
        .in('gig_id', gigIds)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching gig history:', error);
        throw error;
      }
      
      return (data ?? []) as unknown as GigHistoryOutcome[];
    },
    refetchInterval: 30000, // Refetch every 30 seconds
    enabled: !!bandId,
  });

  if (error) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-destructive">
          Failed to load gig history. Please try again shortly.
        </CardContent>
      </Card>
    );
  }

  const handleReviewGig = (outcome: GigHistoryOutcome) => {
    setPendingOutcome(outcome);
    setShowReviewChoice(true);
  };

  const handleWatchStageView = () => {
    if (!pendingOutcome?.gigs?.id) return;
    setReviewGigId(pendingOutcome.gigs.id);
    setShowReviewChoice(false);
    setShowStageViewer(true);
  };

  const handleInstantOutcome = async () => {
    if (!pendingOutcome) return;
    setShowReviewChoice(false);
    await handleViewDetails(pendingOutcome);
  };

  const handleViewDetails = async (outcome: GigHistoryOutcome) => {
    // Fetch song performances for this gig
    const { data: songPerfs } = await supabase
      .from('gig_song_performances')
      .select('*, songs(title, genre, duration_seconds)')
      .eq('gig_outcome_id', outcome.id)
      .order('position');

    const fullOutcome = {
      ...outcome,
      gig_song_performances: (songPerfs ?? []) as GigSongPerformanceRow[],
      breakdown_data: {
        equipment_quality: outcome.equipment_quality_avg || 0,
        crew_skill: outcome.crew_skill_avg || 0,
        band_chemistry: outcome.band_chemistry_level || 0,
        member_skills: outcome.member_skill_avg || 0,
        merch_items_sold: outcome.merch_items_sold || 0
      },
      chemistry_impact: outcome.chemistry_change || 0,
      equipment_wear_cost: outcome.equipment_cost || 0,
      merch_sales: outcome.merch_revenue || 0,
      crew_costs: outcome.crew_cost || 0,
      gear_effects: {
        equipmentQualityBonus: outcome.band_synergy_modifier || 0,
        attendanceBonusPercent: outcome.social_buzz_impact || 0,
        reliabilitySwingReductionPercent: outcome.audience_memory_impact || 0,
        revenueBonusPercent: outcome.promoter_modifier || 0,
        fameBonusPercent: outcome.venue_loyalty_bonus || 0,
        breakdown: (outcome as any).gear_effects?.breakdown,
      }
    } as GigOutcomeWithDetails;
    
    setSelectedOutcome(fullOutcome);
    setShowReport(true);
  };

  if (isLoading) {
    return <div className="flex justify-center p-8">Loading gig history...</div>;
  }

  if (gigHistory.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center text-muted-foreground">
          No gig history yet. Book and perform your first gig!
        </CardContent>
      </Card>
    );
  }

  const totalGigScore = gigHistory.reduce((sum: number, outcome: GigHistoryOutcome) => {
    const numericRating = Number(outcome.overall_rating ?? 0);
    const rating = Number.isFinite(numericRating) ? numericRating : 0;
    return sum + rating;
  }, 0);
  const averageGigScore = gigHistory.length > 0 ? totalGigScore / gigHistory.length : 0;
  const recordedRatings = uiV2Class ? summarizeGigRatings(gigHistory.map(outcome => outcome.overall_rating)) : null;

  return (
    <>
      <div className={uiV2Class ? "space-y-2" : "space-y-4"}>
        <Card className={uiV2Class ? "rm-game-panel" : "border-dashed"}>
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Completed Gigs</p>
              <p className="text-2xl font-semibold">{gigHistory.length}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Gig Score</p>
              <p className="text-2xl font-semibold">{recordedRatings ? recordedRatings.total?.toFixed(1) ?? "—" : totalGigScore.toFixed(1)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Average Score</p>
              <p className="text-2xl font-semibold">{recordedRatings ? recordedRatings.average?.toFixed(1) ?? "—" : averageGigScore.toFixed(1)}</p>
            </div>
          </CardContent>
        </Card>

        {gigHistory.map((outcome: GigHistoryOutcome) => {
          const gig = outcome.gigs;
          const venue = gig?.venues;
          const qualityInputs = [
            outcome.equipment_quality_avg,
            outcome.crew_skill_avg,
            outcome.member_skill_avg,
            outcome.band_chemistry_level
          ].filter((value) => typeof value === 'number') as number[];
          const qualityRating = qualityInputs.length
            ? Math.round(qualityInputs.reduce((sum, value) => sum + value, 0) / qualityInputs.length)
            : null;

          return (
            <Card key={outcome.id} className={uiV2Class ? "rm-game-panel min-w-0" : "hover:bg-accent/50 transition-colors"}>
              <CardHeader className={uiV2Class ? "p-3" : undefined}>
                <div className="flex items-start justify-between">
                  <div className="flex min-w-0 items-center gap-2">
                    {uiV2Class && <ArtworkFrame scene="arena" format="tile" sizes="64px" className="w-16 shrink-0" />}
                    <div className="min-w-0 space-y-1">
                    <CardTitle className={uiV2Class ? "text-base break-words" : "text-lg"}>{venue?.name || 'Unknown Venue'}</CardTitle>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="h-3 w-3" />
                      {gig?.scheduled_date ? format(new Date(gig.scheduled_date), 'PPP') : 'Unknown Date'}
                    </div>
                    </div>
                  </div>
                  <Badge variant={
                    outcome.overall_rating >= 20 ? 'default' :
                    outcome.overall_rating >= 15 ? 'secondary' : 'outline'
                  }>
                    {outcome.performance_grade || 'N/A'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className={uiV2Class ? "p-3 pt-0" : undefined}>
                <div className={uiV2Class ? "grid grid-cols-2 gap-2 mb-3 md:grid-cols-5" : "grid grid-cols-2 md:grid-cols-5 gap-4 mb-4"}>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Star className="h-3 w-3" />
                      Rating
                    </div>
                    <div className="font-semibold">{uiV2Class ? (knownGigNumber(outcome.overall_rating) ? `${outcome.overall_rating.toFixed(1)}/25` : "—") : `${outcome.overall_rating?.toFixed(1)}/25`}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Users className="h-3 w-3" />
                      Attendance
                    </div>
                    <div className="font-semibold">
                      {uiV2Class ? `${knownGigNumber(outcome.actual_attendance) ? outcome.actual_attendance.toLocaleString() : "—"} (${knownGigNumber(outcome.attendance_percentage) ? `${outcome.attendance_percentage.toFixed(0)}%` : "—"})` : `${outcome.actual_attendance} (${outcome.attendance_percentage?.toFixed(0)}%)`}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <DollarSign className="h-3 w-3" />
                      Net Profit
                    </div>
                    <div className={`font-semibold ${outcome.net_profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {uiV2Class && !knownGigNumber(outcome.net_profit) ? "—" : `${outcome.net_profit?.toLocaleString()}`}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <TrendingUp className="h-3 w-3" />
                      Fame Gained
                    </div>
                    <div className="font-semibold text-primary">
                      {uiV2Class ? (knownGigNumber(outcome.fame_gained) ? `${outcome.fame_gained >= 0 ? "+" : ""}${outcome.fame_gained}` : "—") : `+${outcome.fame_gained}`}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Sparkles className="h-3 w-3" />
                      Quality Rating
                    </div>
                    <div className="font-semibold">
                      {qualityRating !== null ? `${qualityRating}/100` : 'N/A'}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    onClick={() => handleReviewGig(outcome)}
                    variant="default"
                    size="sm"
                    className="flex-1 gap-2"
                  >
                    <Play className="h-4 w-4" />
                    Review Gig
                  </Button>
                  <Button
                    onClick={() => handleViewDetails(outcome)}
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-2"
                  >
                    <Award className="h-4 w-4" />
                    Full Report
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
        </div>

        {/* Review Choice Dialog */}
        <Dialog open={showReviewChoice} onOpenChange={setShowReviewChoice}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Music className="h-5 w-5" />
                How would you like to view this gig?
              </DialogTitle>
              <DialogDescription>
                Choose your viewing experience for this performance.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-1 gap-4 mt-4">
              <Button
                onClick={handleWatchStageView}
                size="lg"
                className="h-auto flex-col gap-2 py-4"
              >
                <Play className="h-6 w-6" />
                <span className="font-semibold">3D Stage View</span>
                <span className="text-xs opacity-80">Watch the band, saved player models and performance commentary</span>
              </Button>
              <Button
                onClick={handleInstantOutcome}
                variant="outline"
                size="lg"
                className="h-auto flex-col gap-2 py-4"
              >
                <FastForward className="h-6 w-6" />
                <span className="font-semibold">Instant Outcome</span>
                <span className="text-xs opacity-80">Skip to the full report</span>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        
        {/* Stage View Viewer */}
        {showStageViewer && reviewGigId && (
          <Dialog open={showStageViewer} onOpenChange={setShowStageViewer}>
            <DialogContent className="inset-0 flex h-[100dvh] !max-h-none w-full max-w-none flex-col items-center justify-center overflow-hidden rounded-none border-0 bg-slate-950 p-4 translate-x-0 translate-y-0 !transform-none !animate-none">
              <DialogHeader className="sr-only">
                <DialogTitle>3D Stage View</DialogTitle>
                <DialogDescription>Rewatch this completed performance.</DialogDescription>
              </DialogHeader>
              <CompletedGigStageViewer
                gigId={reviewGigId}
                onViewResult={() => {
                  setShowStageViewer(false);
                  if (pendingOutcome) void handleViewDetails(pendingOutcome);
                }}
                onClose={() => setShowStageViewer(false)}
              />
            </DialogContent>
          </Dialog>
        )}

        {selectedOutcome && (
          <GigOutcomeReport
            isOpen={showReport}
            onClose={() => {
              setShowReport(false);
              setSelectedOutcome(null);
            }}
            outcome={selectedOutcome}
            venueName={selectedOutcome.gigs?.venues?.name || 'Unknown Venue'}
            venueCapacity={selectedOutcome.gigs?.venues?.capacity || 0}
            songs={selectedOutcome.gig_song_performances.map((performance) => ({
              id: performance.song_id || performance.id,
              title: performance.songs?.title || 'Unknown Song'
            }))}
            gearEffects={selectedBandGearEffects ?? selectedOutcome.gear_effects}
            gearNarrative={gearNarrative}
            chemistryLevel={selectedOutcome.band_chemistry_level || 50}
            chemistryChange={selectedOutcome.chemistry_change || 0}
            stageBehaviorUsed={(selectedOutcome as any).stage_behavior_used}
            bandId={bandId}
            gigId={selectedOutcome.gig_id}
          />
        )}
      </>
    );
  };
