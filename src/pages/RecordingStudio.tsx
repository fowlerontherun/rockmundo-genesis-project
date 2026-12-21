import "@/components/fm/ui-v2.css";
import { ProductionWorkspaceHeader } from "@/components/music/ProductionWorkspaceHeader";
import { summarizeRecordingSessions } from "@/components/music/productionPresentation";
import { uiV2Class } from "@/config/uiV2";
import { RecordingProgressScene } from '@/components/game-art/RecordingProgressScene';
import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { RecordingWizard } from "@/components/recording/RecordingWizard";
import { FirstSongRecordingShortcut } from "@/components/recording/FirstSongRecordingShortcut";
import { useFirstSongStarterRewards } from "@/hooks/useFirstSongStarterRewards";
import { CompleteRecordingDialog } from "@/components/recording/CompleteRecordingDialog";
import { RecordedSongsTab } from "@/components/recording/RecordedSongsTab";
import { useRecordingSessions } from "@/hooks/useRecordingData";
import { useCancelRecordingSession } from "@/hooks/useCancelRecordingSession";
import { useAuth } from "@/hooks/use-auth-context";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { useTranslation } from "@/hooks/useTranslation";
import { Music, Plus, Clock, CheckCircle2, X, AlertCircle, Disc3, ListMusic, CalendarClock, RotateCcw, Trash2 } from "lucide-react";
import { MusicWorkflowNav } from "@/components/music/MusicWorkflowNav";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { Badge } from "@/components/ui/badge";
import { formatDistanceToNow } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { resolveActiveBandMembership } from "@/utils/activeBandMembership";

export default function RecordingStudio() {
  const { session } = useAuth();
  const { profileId } = useActiveProfile();
  const { rewards: starterRewards } = useFirstSongStarterRewards(profileId);
  const isStarterBooking = (recordingSession: any) => recordingSession.session_data?.starter_pass_used === true || starterRewards.data?.bookingId === recordingSession.id;
  const { currentCity } = useGameData();
  const { t } = useTranslation();
  const [progressNow, setProgressNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setProgressNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const [sessionSearch, setSessionSearch] = useState("");
  const [sessionStatus, setSessionStatus] = useState("all");
  const [wizardOpen, setWizardOpen] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const [userBandId, setUserBandId] = useState<string | null>(null);
  const [labelCompanyId, setLabelCompanyId] = useState<string | null>(null);
  const [bookingActionSessionId, setBookingActionSessionId] = useState<string | null>(null);
  const cancelRecording = useCancelRecordingSession();
  
  const currentCityId = currentCity?.id || "";
  
  const { data: sessions, isLoading, error: sessionsError, refetch: retrySessions } = useRecordingSessions(profileId || null, session?.user?.id || null);

  const matchingSessions = useMemo(() => {
    const search = sessionSearch.trim().toLocaleLowerCase();
    return (sessions ?? []).filter((s: any) =>
      (sessionStatus === "all" || s.status === sessionStatus) &&
      (!search || [s.songs?.title, s.city_studios?.name, s.recording_producers?.name]
        .some(value => typeof value === "string" && value.toLocaleLowerCase().includes(search)))
    );
  }, [sessions, sessionSearch, sessionStatus]);

  useEffect(() => {
    let cancelled = false;
    setUserBandId(null);
    setLabelCompanyId(null);
    const loadUserBand = async () => {
      if (!session?.user?.id) return;

      const bandMemberships = await resolveActiveBandMembership(
        profileId,
        session.user.id,
      );

      if (cancelled) return;
      if (bandMemberships?.band_id) {
        setUserBandId(bandMemberships.band_id);
        
        const { data: contract, error: contractError } = await supabase
          .from('artist_label_contracts')
          .select('labels(company_id)')
          .eq('band_id', bandMemberships.band_id)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle();
        
        if (cancelled) return;
        if (contractError) { console.warn("Could not load active label contract", contractError); setLabelCompanyId(null); }
        else setLabelCompanyId((contract as any)?.labels?.company_id ?? null);
      } else {
        setUserBandId(null);
        setLabelCompanyId(null);
      }
    };

    void loadUserBand().catch(error => { if (!cancelled) { console.error("Could not resolve recording band", error); setUserBandId(null); setLabelCompanyId(null); } });
    return () => { cancelled = true; };
  }, [session?.user?.id, profileId]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'in_progress':
        return <Clock className="h-4 w-4 text-blue-500 motion-safe:animate-pulse" />;
      case 'cancelled':
        return <X className="h-4 w-4 text-red-500" />;
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return <Clock className="h-4 w-4 text-yellow-500" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return <Badge variant="default">{t('common.completed')}</Badge>;
      case 'in_progress':
        return <Badge variant="secondary">{t('gigs.inProgress')}</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">{t('gigs.cancelled')}</Badge>;
      case 'failed':
        return <Badge variant="destructive">Failed</Badge>;
      default:
        return <Badge variant="outline">{uiV2Class && status !== "scheduled" ? status?.replaceAll("_", " ") || "Status unavailable" : t('gigs.scheduled')}</Badge>;
    }
  };

  const canChangeBooking = (recordingSession: any) =>
    recordingSession?.status === 'scheduled' &&
    !!recordingSession?.scheduled_start &&
    new Date(recordingSession.scheduled_start) > new Date();

  const handleBookingAction = async (recordingSession: any, mode: 'cancel' | 'reschedule') => {
    if (!canChangeBooking(recordingSession) || bookingActionSessionId) return;
    const songTitle = recordingSession.songs?.title || 'this recording session';

    if (mode === 'reschedule') {
      if (isStarterBooking(recordingSession)) return;
      // Never create a second paid booking before the first was cancelled and
      // refunded. Until there is a server-atomic swap RPC, make this explicit.
      if (!window.confirm('Rescheduling first cancels and refunds the original session. You will then choose a replacement; the original slot cannot be restored automatically. Continue?')) return;
      setBookingActionSessionId(recordingSession.id);
      try {
        await cancelRecording.mutateAsync({ sessionId: recordingSession.id, reason: 'rescheduled_by_player' });
        toast.info('Original session cancelled and refunded. Choose the replacement date and complete a new booking.');
        setWizardOpen(true);
      } catch (error) {
        console.warn('Recording replacement blocked: original cancellation failed', error);
      } finally {
        setBookingActionSessionId(null);
      }
      return;
    }
    if (!window.confirm(isStarterBooking(recordingSession) ? `Cancel “${songTitle}”? Your one-use Starter Studio Pass will not be returned.` : `Cancel “${songTitle}”? The original session will be cancelled and refunded.`)) return;
    setBookingActionSessionId(recordingSession.id);
    try {
      await cancelRecording.mutateAsync({ sessionId: recordingSession.id, reason: 'cancelled_by_player' });
    } catch (error) {
      // No replacement can be booked following an unconfirmed cancellation.
      console.warn('Recording cancellation not confirmed; original booking remains active', error);
    } finally {
      setBookingActionSessionId(null);
    }
  };

  const renderBookingActions = (recordingSession: any) => {
    if (!canChangeBooking(recordingSession)) return null;
    const isWorking = bookingActionSessionId === recordingSession.id && cancelRecording.isPending;

    return (
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        {!isStarterBooking(recordingSession) && <Button
          size="sm"
          variant="outline"
          disabled={isWorking || !!bookingActionSessionId}
          onClick={() => void handleBookingAction(recordingSession, 'reschedule')}
        >
          <RotateCcw className="h-4 w-4 mr-1" />
          {isWorking ? 'Updating…' : 'Reschedule'}
        </Button>}
        <Button
          size="sm"
          variant="destructive"
          disabled={isWorking || !!bookingActionSessionId}
          onClick={() => void handleBookingAction(recordingSession, 'cancel')}
        >
          <Trash2 className="h-4 w-4 mr-1" />
          {isWorking ? 'Cancelling…' : 'Cancel'}
        </Button>
      </div>
    );
  };

  return (
    <FMPageScaffold
      className={uiV2Class}
      title={t('recording.title')}
      subtitle={t('recording.recordingProgress', 'Record your songs with professional producers and studios')}
      icon={Music}
      backTo="/hub/music"
      backLabel="Back to Music Hub"
      headerActions={
        <Button onClick={() => setWizardOpen(true)} size="default" className="w-full sm:w-auto flex-shrink-0">
          <Plus className="h-5 w-5 mr-2" />
          {t('recording.startSession', 'New Recording')}
        </Button>
      }
    >
      <MusicWorkflowNav current="record" />
      {uiV2Class && <ProductionWorkspaceHeader
        kind="recording"
        metrics={summarizeRecordingSessions(!profileId || isLoading || sessionsError ? null : sessions ?? null)}
        context={currentCity?.name ? `Current city: ${currentCity.name}` : "Current city unavailable"}
        onPrimaryAction={() => setWizardOpen(true)}
      />}

      {profileId && session?.user?.id && <FirstSongRecordingShortcut key={profileId} profileId={profileId} userId={session.user.id} currentCityId={currentCityId} />}

      {!currentCityId && (
        <Card className="bg-yellow-500/10 border-yellow-500/20">
          <CardContent className="pt-6 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-yellow-600 dark:text-yellow-400 flex-shrink-0 mt-0.5" />
            <p className="text-yellow-600 dark:text-yellow-400">
              {t('travel.currentLocation', 'You need to set your current city first.')}{" "}
              <Link to="/travel" className="underline font-medium">
                {t('travel.title')}
              </Link>{" "}
              {t('recording.selectStudio', 'to access recording studios.')}
            </p>
          </CardContent>
        </Card>
      )}

      {(() => {
        const upcomingSessions = (sessions || []).filter((s: any) => {
          if (s.status !== 'scheduled' && s.status !== 'in_progress') return false;
          return true;
        }).sort((a: any, b: any) =>
          Number(b.status === "in_progress") - Number(a.status === "in_progress") || new Date(a.scheduled_start).getTime() - new Date(b.scheduled_start).getTime()
        );

        return (
      <Tabs defaultValue="upcoming" className="space-y-3">
        <SummaryTabsList label="Recording studio sections" className="lg:grid-cols-3">
          <SummaryTab tab="upcoming" title="Active & upcoming" icon={CalendarClock}
            value={isLoading ? "Loading…" : sessionsError || !sessions ? "Unavailable" : upcomingSessions.length}
            description="Scheduled or in progress · manage bookings" />
          <SummaryTab tab="sessions" title="All sessions" icon={ListMusic}
            value={isLoading ? "Loading…" : sessionsError || !sessions ? "Unavailable" : sessions.length}
            description="Loaded session records · search and filter" />
          <SummaryTab tab="recorded" title={t('recording.recordedSongs')} icon={Disc3}
            description="Recorded versions and release preparation" />
        </SummaryTabsList>

        <TabsContent value="sessions">
          <Card>
            <CardHeader>
              <CardTitle>{t('recording.currentSession', 'Recording Sessions')}</CardTitle>
              <CardDescription>
                {t('recording.recordingHistory', 'Track your current and past recording sessions')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!isLoading && !sessionsError && !!sessions?.length && (
                <div className="mb-4 flex flex-wrap items-end gap-3">
                  <div className="min-w-0 flex-1 basis-48 space-y-1">
                    <Label htmlFor="recording-history-search">Search sessions</Label>
                    <Input id="recording-history-search" value={sessionSearch} onChange={e => setSessionSearch(e.target.value)} placeholder="Song, studio or producer" />
                  </div>
                  <div className="w-full space-y-1 sm:w-44">
                    <Label htmlFor="recording-history-status">Session status</Label>
                    <Select value={sessionStatus} onValueChange={setSessionStatus}>
                      <SelectTrigger id="recording-history-status"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All statuses</SelectItem>
                        <SelectItem value="scheduled">Scheduled</SelectItem>
                        <SelectItem value="in_progress">In progress</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="failed">Failed</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {(sessionSearch || sessionStatus !== "all") && <Button variant="outline" onClick={() => { setSessionSearch(""); setSessionStatus("all"); }}>Clear filters</Button>}
                  <p role="status" className="w-full text-xs text-muted-foreground">Showing {matchingSessions.length} of {sessions.length} sessions</p>
                </div>
              )}
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">
                  {t('common.loading')}
                </div>
              ) : sessionsError ? (
                <div className="text-center py-12 space-y-2 text-destructive">
                  <AlertCircle className="h-12 w-12 mx-auto" />
                  <p className="font-medium">Unable to load recording sessions</p>
                  <p className="text-sm text-muted-foreground">{sessionsError instanceof Error ? sessionsError.message : 'Please try again.'}</p>
                  <Button size="sm" variant="outline" onClick={() => void retrySessions()}>Retry</Button>
                </div>
              ) : !sessions || sessions.length === 0 ? (
                <div className="text-center py-12 space-y-4">
                  <Music className="h-12 w-12 text-muted-foreground mx-auto" />
                  <div>
                    <p className="text-muted-foreground font-medium">{t('common.noResults', 'No recording sessions yet')}</p>
                    <p className="text-sm text-muted-foreground mt-2">
                      {t('recording.selectSong', 'Start by creating songs in the')}{" "}
                      <Link to="/songwriting" className="text-primary underline font-medium">
                        {t('nav.songwriting')}
                      </Link>{" "}
                      {t('recording.selectSong', 'section, then come back here to record them professionally.')}
                    </p>
                  </div>
                </div>
              ) : matchingSessions.length === 0 ? (
                <div className="space-y-2 py-8 text-center">
                  <p className="font-medium">No sessions match your filters</p>
                  <Button variant="outline" onClick={() => { setSessionSearch(""); setSessionStatus("all"); }}>Show all sessions</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {matchingSessions.map((recordingSession: any) => (
                    <Card key={recordingSession.id} className={uiV2Class ? "rm-game-panel min-w-0" : undefined}>
                      <CardContent className={uiV2Class ? "p-3" : "p-4"}>
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              {getStatusIcon(recordingSession.status)}
                              <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                                {recordingSession.songs?.title || 'Unknown Song'}
                              </h3>
                              {getStatusBadge(recordingSession.status)}
                            </div>
                            
                            <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                              <div>{t('recording.selectStudio', 'Studio')}: {recordingSession.city_studios?.name || 'N/A'}</div>
                              <div>{uiV2Class ? "Producer" : t('recording.selectSong', 'Producer')}: {recordingSession.recording_producers?.name || 'N/A'}</div>
                              <div>{t('recording.duration')}: {recordingSession.duration_hours} {t('time.hours')}</div>
                              <div>{t('releases.cost')}: {uiV2Class && recordingSession.total_cost == null ? "Unavailable" : "$" + Number(recordingSession.total_cost || 0).toLocaleString()}</div>
                            </div>

                            <RecordingProgressScene status={recordingSession.status} start={recordingSession.scheduled_start} end={recordingSession.scheduled_end} now={progressNow} />

                            {recordingSession.status === 'completed' && recordingSession.quality_improvement > 0 && (
                              <div className="mt-2 text-sm">
                                <span className="text-muted-foreground">{t('recording.qualityBoost')}: </span>
                                <span className="font-semibold text-green-600">
                                  +{recordingSession.quality_improvement}
                                </span>
                              </div>
                            )}

                            {recordingSession.status === 'failed' && (
                              <div className="mt-2 text-sm text-red-500">
                                <AlertCircle className="h-3 w-3 inline mr-1" />
                                {(recordingSession as any).session_data?.failure_reason || (uiV2Class ? 'Failure reason unavailable' : 'Band members were not in the studio city')}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-col items-end gap-2">
                            <div className="text-sm text-muted-foreground text-right">
                              {recordingSession.completed_at ? (
                                <div>{t('common.completed')} {formatDistanceToNow(new Date(recordingSession.completed_at))} {t('time.ago')}</div>
                              ) : recordingSession.status === 'in_progress' ? (
                                <div>{Date.parse(recordingSession.scheduled_end) <= Date.now() ? 'Awaiting outcome' : `Ends ${formatDistanceToNow(new Date(recordingSession.scheduled_end), { addSuffix: true })}`}</div>
                              ) : recordingSession.status === 'scheduled' && recordingSession.scheduled_start ? (
                                <div>{Date.parse(recordingSession.scheduled_start) <= Date.now() ? "Awaiting start update" : `Starts ${formatDistanceToNow(new Date(recordingSession.scheduled_start), { addSuffix: true })}`}</div>
                              ) : (
                                <div>{t('common.create', 'Created')} {formatDistanceToNow(new Date(recordingSession.created_at))} {t('time.ago')}</div>
                              )}
                            </div>
                            {renderBookingActions(recordingSession)}
                            {recordingSession.status === 'in_progress' && new Date(recordingSession.scheduled_end) <= new Date() && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setSelectedSession(recordingSession);
                                  setCompleteDialogOpen(true);
                                }}
                              >
                                <CheckCircle2 className="h-4 w-4 mr-1" />
                                {t('recording.finalizeRecording', 'Complete')}
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="upcoming">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-primary" />
                Active & upcoming recording sessions
              </CardTitle>
              <CardDescription>
                Manage future bookings or view sessions already in progress
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">{t('common.loading')}</div>
              ) : sessionsError ? (
                <div className="text-center py-12 space-y-2 text-destructive">
                  <AlertCircle className="h-12 w-12 mx-auto" />
                  <p className="font-medium">Unable to load upcoming sessions</p>
                  <p className="text-sm text-muted-foreground">{sessionsError instanceof Error ? sessionsError.message : 'Please try again.'}</p>
                  <Button size="sm" variant="outline" onClick={() => void retrySessions()}>Retry</Button>
                </div>
              ) : upcomingSessions.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <CalendarClock className="h-12 w-12 text-muted-foreground mx-auto" />
                  <p className="text-muted-foreground font-medium">No upcoming sessions booked</p>
                  <p className="text-sm text-muted-foreground">
                    Book a new session to see it appear here.
                  </p>
                  <Button onClick={() => setWizardOpen(true)}>New recording</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingSessions.map((recordingSession: any) => (
                    <Card key={recordingSession.id} className={uiV2Class ? "rm-game-panel min-w-0 border-primary/30" : "border-primary/30"}>
                      <CardContent className={uiV2Class ? "p-3" : "p-4"}>
                        <div className="flex items-start justify-between gap-4 flex-wrap">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              {getStatusIcon(recordingSession.status)}
                              <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">{recordingSession.songs?.title || 'Unknown Song'}</h3>
                              {getStatusBadge(recordingSession.status)}
                            </div>
                            <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                              <div>Studio: {recordingSession.city_studios?.name || 'N/A'}</div>
                              <div>Producer: {recordingSession.recording_producers?.name || (uiV2Class ? "Not recorded" : "Self-produced")}</div>
                              <div>Duration: {recordingSession.duration_hours}h</div>
                              <div>Cost: {uiV2Class && recordingSession.total_cost == null ? "Unavailable" : "$" + Number(recordingSession.total_cost || 0).toLocaleString()}</div>
                            </div>
                          </div>
                          <div className="text-sm w-full sm:w-auto sm:min-w-[190px] sm:text-right">
                            <div className="text-xs uppercase text-muted-foreground">
                              {recordingSession.status === 'in_progress' ? (Date.parse(recordingSession.scheduled_end) <= progressNow ? 'Awaiting outcome' : 'Ends') : (Date.parse(recordingSession.scheduled_start) <= progressNow ? 'Awaiting start update' : 'Starts')}
                            </div>
                            <div className="font-semibold">
                              {new Date(recordingSession.status === 'in_progress' ? recordingSession.scheduled_end : recordingSession.scheduled_start).toLocaleString()}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {Date.parse(recordingSession.status === 'in_progress' ? recordingSession.scheduled_end : recordingSession.scheduled_start) > progressNow ? formatDistanceToNow(new Date(recordingSession.status === 'in_progress' ? recordingSession.scheduled_end : recordingSession.scheduled_start), { addSuffix: true }) : "Scheduled time has passed"}
                            </div>
                            {renderBookingActions(recordingSession)}
                            {recordingSession.status === "in_progress" && new Date(recordingSession.scheduled_end).getTime() <= progressNow && <Button size="sm" onClick={() => { setSelectedSession(recordingSession); setCompleteDialogOpen(true); }}>Complete recording</Button>}
                          </div>
                        </div>
                        <RecordingProgressScene status={recordingSession.status} start={recordingSession.scheduled_start} end={recordingSession.scheduled_end} now={progressNow} />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recorded">
          <Card>
            <CardHeader>
              <CardTitle>{t('recording.recordedSongs')}</CardTitle>
              <CardDescription>
                {t('recording.recordingHistory', 'View all your recorded songs and their versions')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild size="sm" className="mb-3"><Link to="/release-manager">Manage releases</Link></Button>
              <RecordedSongsTab userId={session?.user?.id || ""} profileId={profileId} bandId={userBandId} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
        );
      })()}

      <RecordingWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        userId={session?.user?.id || ""}
        profileId={profileId}
        currentCityId={currentCityId}
        bandId={userBandId}
        labelCompanyId={labelCompanyId}
      />

      {selectedSession && (
        <CompleteRecordingDialog
          open={completeDialogOpen}
          onOpenChange={setCompleteDialogOpen}
          sessionId={selectedSession.id}
          songTitle={selectedSession.songs?.title || "Unknown Song"}
        />
      )}
    </FMPageScaffold>
  );
}
