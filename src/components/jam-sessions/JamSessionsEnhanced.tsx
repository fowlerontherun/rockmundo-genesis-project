import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TabsContent } from "@/components/ui/tabs";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useJamSessions } from "@/hooks/useJamSessions";
import { useJamSessionBooking } from "@/hooks/useJamSessionBooking";
import { useJamSessionChallenges } from "@/hooks/useJamSessionChallenges";
import { JamSessionCard } from "./JamSessionCard";
import { JamSessionHistory } from "./JamSessionHistory";
import { JamSessionBookingDialog } from "./JamSessionBookingDialog";
import { JamSessionChat } from "./JamSessionChat";
import { JamCommentaryFeed } from "./JamCommentaryFeed";
import { JamVoiceChat } from "./JamVoiceChat";
import { JamOutcomeReportDialog } from "./JamOutcomeReportDialog";
import { JamSessionMoodMeter } from "./JamSessionMoodMeter";
import { JamSessionVenueTraits } from "./JamSessionVenueTraits";
import { JamSessionChallengeCard } from "./JamSessionChallengeCard";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, Music4, Zap, Users, Play, Plus, CalendarDays, Clock, DollarSign, Target } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { SectionTabs, SectionTabsList, SectionTab } from "@/components/hub/SectionTabs";

export const JamSessionsEnhanced = () => {
  const { profileId, isLoading } = useActiveProfile();
  if (!profileId) return <p role="status">{isLoading ? "Loading character…" : "Select an active character to join a jam."}</p>;
  return <CharacterJamLobby key={profileId} />;
};

const CharacterJamLobby = () => {
  const { toast } = useToast();
  const {
    sessions,
    activeSessions,
    completedSessions,
    myOutcomes,
    historyError,
    historyLoading,
    retryHistory,
    isLoading,
    isError,
    refetch,
    startSession,
    completeSession,
    cancelSession,
    isStarting,
    isCompleting,
    isCancelling,
    lastResults,
    clearResults,
  } = useJamSessions();
  
  const { joinJamSession, profile } = useJamSessionBooking();
  const { challenges } = useJamSessionChallenges();

  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [showResultsDialog, setShowResultsDialog] = useState(false);
  const [joiningSessionId, setJoiningSessionId] = useState<string | null>(null);

  const activeSessionId = profile?.id && activeSessions.find(session =>
    session.status === "active" &&
    (session.host_id === profile.id || session.participant_ids?.includes(profile.id))
  )?.id;

  // Show results dialog when session completes
  useEffect(() => {
    if (lastResults) {
      setShowResultsDialog(true);
    }
  }, [lastResults]);

  const totalXpEarned = myOutcomes.reduce((sum, o) => sum + o.xp_earned, 0);
  const sessionsCompleted = myOutcomes.length;

  const handleJoinSession = async (sessionId: string) => {
    setJoiningSessionId(sessionId);
    try {
      await joinJamSession(sessionId);
    } catch (error: any) {
      toast({
        title: "Unable to join session",
        description: error.message || "An error occurred",
        variant: "destructive",
      });
    } finally {
      setJoiningSessionId(null);
    }
  };

  // Check if user is a participant of a session
  const isUserParticipant = (session: any) => {
    if (!profile?.id) return false;
    return session.host_id === profile.id || session.participant_ids?.includes(profile.id);
  };

  return (
    <FMPageScaffold
      title="Jam Sessions"
      subtitle="Book rehearsal rooms, collaborate with musicians, and earn XP rewards."
      icon={Music4}
      backTo="/hub/band-live"
      headerActions={
        <Button onClick={() => setIsBookingOpen(true)} size="sm">
          <Plus className="h-4 w-4 mr-2" />
          Book Session
        </Button>
      }
    >

      {/* Stats Overview */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Play className="h-8 w-8 text-green-500" />
            <div>
              <p className="text-2xl font-bold">{isLoading || isError ? "—" : activeSessions.length}</p>
              <p className="text-sm text-muted-foreground">Active Sessions</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Users className="h-8 w-8 text-blue-500" />
            <div>
              <p className="text-2xl font-bold">{historyLoading || historyError ? "—" : sessionsCompleted}</p>
              <p className="text-sm text-muted-foreground">Sessions Completed</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Zap className="h-8 w-8 text-yellow-500" />
            <div>
              <p className="text-2xl font-bold">{historyLoading || historyError ? "—" : totalXpEarned}</p>
              <p className="text-sm text-muted-foreground">Total XP Earned</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <CalendarDays className="h-8 w-8 text-purple-500" />
            <div>
              <p className="text-2xl font-bold">{completedSessions.length}</p>
              <p className="text-sm text-muted-foreground">All Completed</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Active Session Panel with Chat & Commentary */}
      {activeSessionId && (
        <Card className="border-2 border-primary/30">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse" />
                Active Jam Session
              </CardTitle>
              <Badge variant="default" className="bg-green-500">LIVE</Badge>
            </div>
            <CardDescription>
              You're currently in a jam session. Chat with other musicians and watch the live commentary!
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Mood Meter & Venue Traits */}
            {(() => {
              const activeSession = activeSessions.find(s => s.id === activeSessionId);
              return activeSession ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <JamSessionMoodMeter 
                    mood={(activeSession as any).mood_score || 50} 
                    synergy={(activeSession as any).synergy_score || 50} 
                  />
                  <div className="space-y-3">
                    <JamSessionVenueTraits venueTrait={(activeSession as any).venue_trait} />
                    {(activeSession as any).challenge_id && (
                      <div className="space-y-1">
                        <span className="text-xs font-medium flex items-center gap-1">
                          <Target className="h-3 w-3" /> Active Challenge
                        </span>
                        {challenges.filter(c => c.id === (activeSession as any).challenge_id).map(c => (
                          <JamSessionChallengeCard 
                            key={c.id} 
                            challenge={c} 
                            isActive 
                            isCompleted={(activeSession as any).challenge_completed} 
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : null;
            })()}

            {/* Voice Chat */}
            <JamVoiceChat sessionId={activeSessionId} />
            
            {/* Chat & Commentary */}
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="h-[400px]">
                <JamSessionChat 
                  sessionId={activeSessionId} 
                  sessionName="Active Session" 
                />
              </div>
              <div className="h-[400px]">
                <JamCommentaryFeed 
                  sessionId={activeSessionId} 
                  isActive={true} 
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <SectionTabs param="jam" defaultTab="lobby" tabs={["lobby", "challenges", "history"]} className="space-y-4">
        <SectionTabsList label="Jam session sections">
          <SectionTab tab="lobby" title="Session Lobby" />
          <SectionTab tab="challenges" title="Challenges" icon={Target} />
          <SectionTab tab="history" title="My History" />
        </SectionTabsList>

        <TabsContent value="lobby" className="space-y-4">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          ) : isError ? (
            <div role="alert">
              Could not load jam sessions.
              <Button onClick={() => void refetch()}>Retry</Button>
            </div>
          ) : activeSessions.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Music4 className="h-16 w-16 mx-auto mb-4 text-muted-foreground opacity-50" />
                <h3 className="text-lg font-semibold">No active sessions</h3>
                <p className="text-muted-foreground mb-4">
                  Book a rehearsal room and start jamming!
                </p>
                <Button onClick={() => setIsBookingOpen(true)}>
                  <CalendarDays className="mr-2 h-4 w-4" />
                  Book a Session
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {activeSessions.map((session) => {
                const isHost = session.host_id === profile?.id;
                const isParticipant = isUserParticipant(session);
                
                return (
                  <Card key={session.id} className="relative">
                    <JamSessionCard
                      session={session}
                      isHost={isHost}
                      isParticipant={isParticipant}
                      onJoin={() => handleJoinSession(session.id)}
                      onStart={() => startSession(session.id)}
                      onComplete={() => completeSession({ sessionId: session.id, participants: session.participant_ids || [] })}
                      onCancel={() => cancelSession(session.id)}
                      isJoining={joiningSessionId === session.id}
                      isStarting={isStarting}
                      isCompleting={isCompleting}
                      isCancelling={isCancelling}
                    />
                    
                    {/* Show session details - scheduled time, cost, etc. */}
                    {(session as any).scheduled_start && (
                      <div className="px-4 pb-4 flex flex-wrap gap-2 text-xs text-muted-foreground border-t pt-3 mt-2">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date((session as any).scheduled_start).toLocaleString()}
                        </span>
                        {(session as any).duration_hours && (
                          <span>• {(session as any).duration_hours}h duration</span>
                        )}
                        {(session as any).cost_per_participant && (
                          <span className="flex items-center gap-1">
                            <DollarSign className="h-3 w-3" />
                            ${((session as any).cost_per_participant / 100).toFixed(2)}/person
                          </span>
                        )}
                      </div>
                    )}
                    {/* Venue Trait */}
                    {(session as any).venue_trait && (
                      <div className="px-4 pb-3">
                        <JamSessionVenueTraits venueTrait={(session as any).venue_trait} />
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="challenges" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Target className="h-5 w-5" />
                Session Challenges
              </CardTitle>
              <CardDescription>
                Complete challenges during jam sessions to earn bonus XP. Challenges are checked when a session ends.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {challenges.map((challenge) => (
                  <JamSessionChallengeCard key={challenge.id} challenge={challenge} />
                ))}
              </div>
              {challenges.length === 0 && (
                <p className="text-center text-muted-foreground py-8">No challenges available right now.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          {historyError ? (
            <div role="alert">
              Could not load session history.
              <Button onClick={() => void retryHistory()}>Retry</Button>
            </div>
          ) : historyLoading ? <p role="status">Loading history…</p> : <JamSessionHistory outcomes={myOutcomes} />}
        </TabsContent>
      </SectionTabs>

      {/* Booking Dialog */}
      <JamSessionBookingDialog
        open={isBookingOpen}
        onOpenChange={setIsBookingOpen}
        onSuccess={(sessionId) => {
          toast({
            title: "Session booked!",
            description: "Your jam session has been scheduled.",
          });
        }}
      />

      {/* Results Dialog */}
      <JamOutcomeReportDialog
        open={showResultsDialog}
        onOpenChange={(open) => {
          setShowResultsDialog(open);
          if (!open) clearResults();
        }}
        results={lastResults}
      />
    </FMPageScaffold>
  );
};

export default JamSessionsEnhanced;
