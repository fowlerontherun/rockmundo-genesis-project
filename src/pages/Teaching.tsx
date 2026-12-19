import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Mail } from "lucide-react";
import { useState, useMemo } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  BookOpen,
  GraduationCap,
  Users,
  Clock,
  Star,
  XCircle,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";
import { SkillSystemProvider } from "@/hooks/SkillSystemProvider";
import {
  useTeaching,
  TIER_CONFIG,
  type TeachingSession,
} from "@/hooks/useTeaching";
import { useSkillSystem } from "@/hooks/useSkillSystem";
import { useMergedSkillDefinitions } from "@/utils/skillDefinitions";
import { toast } from "@/hooks/use-toast";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

function TeachingInner() {
  const [sectionTab, setSectionTab] = useSectionTab("teach", ["teach", "invites", "active", "history"]);
  const {
    teachingTier,
    getTeachableSkills,
    getSkillLevel,
    calculateXp,
    validateSession,
    startTeachingSession,
    respondSession,
    cancelSession,
    profileId,
    pendingSessions,
    sessionsError,
    activeSessions,
    completedSessions,
    cancelledSessions,
    loading,
    friendsLoading,
    friendProfiles,
    activeTeachingCount,
    tierConfig,
    getSessionProgress,
    getTimeRemaining,
  } = useTeaching();

  const { definitions } = useSkillSystem();
  const { map: skillMap } = useMergedSkillDefinitions(definitions);

  const [selectedSkill, setSelectedSkill] = useState<string>("");
  const [selectedFriend, setSelectedFriend] = useState<string>("");
  const [selectedDuration, setSelectedDuration] = useState<string>("3");
  const [isStarting, setIsStarting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const teachableSkills = getTeachableSkills();
  const friendList = Object.values(friendProfiles);

  // Pre-validate selected session
  const preValidation = useMemo(() => {
    if (!selectedSkill || !selectedFriend) return null;
    return validateSession(selectedFriend, selectedSkill);
  }, [selectedSkill, selectedFriend, validateSession]);

  // Calculate preview XP for selected options
  const xpPreview = useMemo(() => {
    if (!selectedSkill || !teachingTier) return null;
    const level = getSkillLevel(selectedSkill);
    return calculateXp(teachingTier, level);
  }, [selectedSkill, teachingTier, getSkillLevel, calculateXp]);

  const handleStartSession = async () => {
    if (!selectedSkill || !selectedFriend) return;
    setIsStarting(true);
    const { session, error } = await startTeachingSession(
      selectedFriend,
      selectedSkill,
      parseInt(selectedDuration),
    );
    setIsStarting(false);

    if (session) {
      toast({
        title: "Teaching invitation sent",
        description: `Your friend must accept the ${selectedDuration}-day lesson before any sessions are scheduled.`,
      });
      setSelectedSkill("");
      setSelectedFriend("");
    } else {
      toast({
        title: "Failed to start session",
        description: error ?? "Unknown error",
        variant: "destructive",
      });
    }
  };

  const handleRespond = async (sessionId: string, accept: boolean) => {
    setRespondingId(sessionId);
    const { success, error } = await respondSession(sessionId, accept);
    setRespondingId(null);
    toast(success
      ? { title: accept ? "Teaching accepted" : "Invitation declined",
          description: accept ? "Daily one-hour lessons have been added to both calendars." : undefined }
      : { title: "Unable to respond", description: error, variant: "destructive" });
  };

  const handleCancelSession = async (sessionId: string) => {
    setCancellingId(sessionId);
    const success = await cancelSession(sessionId);
    setCancellingId(null);

    if (success) {
      toast({
        title: "Session Cancelled",
        description: "The teaching session has been cancelled.",
      });
    } else {
      toast({ title: "Failed to cancel", variant: "destructive" });
    }
  };

  const getSkillName = (slug: string) =>
    skillMap.get(slug)?.displayName ?? slug;

  const getProfileName = (profileId: string) => {
    const p = friendProfiles[profileId];
    return p ? p.display_name || p.username : profileId.slice(0, 8);
  };

  const getRoleBadge = (
    session: TeachingSession,
    myProfileId: string | undefined,
  ) => {
    if (!myProfileId) return null;
    if (session.teacher_profile_id === myProfileId) {
      return (
        <Badge
          variant="outline"
          className="text-xs bg-primary/10 text-primary border-primary/30"
        >
          Teaching
        </Badge>
      );
    }
    return (
      <Badge
        variant="outline"
        className="text-xs bg-accent/50 text-accent-foreground border-accent/30"
      >
        Learning
      </Badge>
    );
  };

  const invitationCards = (
    <div className="space-y-3">
      {pendingSessions.length === 0 ? (
        <Card><CardContent className="py-6 text-sm text-muted-foreground">
          No teaching invitations awaiting a response.
        </CardContent></Card>
      ) : pendingSessions.map((session) => {
        const invitedStudent = session.student_profile_id === profileId;
        return (
          <Card key={session.id}>
            <CardContent className="py-4 space-y-3">
              <p className="font-medium">{getSkillName(session.skill_slug)} — {session.session_duration_days} day(s)</p>
              <p className="text-sm text-muted-foreground">
                {getProfileName(session.teacher_profile_id)} invited {getProfileName(session.student_profile_id)}.
                {invitedStudent
                  ? " Accept to book a one-hour lesson on each day, beginning around two hours later. Both calendars must be free."
                  : " Awaiting the student's consent; nothing is booked or rewarded yet."}
              </p>
              <div className="flex flex-wrap gap-2">
                {invitedStudent ? (
                  <>
                    <Button size="sm" disabled={respondingId === session.id}
                      onClick={() => void handleRespond(session.id, true)}>Accept invitation</Button>
                    <Button size="sm" variant="outline" disabled={respondingId === session.id}
                      onClick={() => void handleRespond(session.id, false)}>Decline</Button>
                  </>
                ) : (
                  <Button size="sm" variant="outline" disabled={cancellingId === session.id}
                    onClick={() => void handleCancelSession(session.id)}>Withdraw invitation</Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );

  // ---- UNLOCKED STATE ----
  if (!teachingTier) {
    return (
      <FMPageScaffold
        title="Teaching"
        subtitle="Teach your skills to friends and earn bonus XP."
        icon={GraduationCap}
        backTo="/hub/career"
      >
        {sessionsError && <Card role="alert"><CardContent className="py-3 text-destructive text-sm">
          Teaching sessions could not be loaded: {sessionsError}
        </CardContent></Card>}
        {pendingSessions.length > 0 && (
          <Card><CardHeader><CardTitle>Teaching invitations</CardTitle></CardHeader>
            <CardContent>{invitationCards}</CardContent></Card>
        )}
        {activeSessions.length > 0 && (
          <Card><CardHeader><CardTitle>Lessons you're attending</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {activeSessions.map((session) => <p key={session.id} className="text-sm">
                {getSkillName(session.skill_slug)} — {session.status}
              </p>)}
            </CardContent></Card>
        )}
        {completedSessions.length > 0 && (
          <Card><CardHeader><CardTitle>Completed lessons</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {completedSessions.map((session) => <p key={session.id} className="text-sm">
                {getSkillName(session.skill_slug)} — +{session.student_xp_earned} skill XP
              </p>)}
            </CardContent></Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="h-6 w-6" />
              Teaching
            </CardTitle>
            <CardDescription>
              Unlock the Teaching skill tree to teach your skills to friends and
              earn bonus XP.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8">
              <BookOpen className="h-16 w-16 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">
                Teaching Not Unlocked
              </h3>
              <p className="text-muted-foreground max-w-md mx-auto">
                You need to unlock the <strong>Basic Teaching</strong> skill to
                start teaching other players. Visit the Skills page to unlock
                it.
              </p>
              <div className="mt-6 space-y-3 text-left max-w-sm mx-auto">
                {(["basic", "professional", "mastery"] as const).map((tier) => {
                  const config = TIER_CONFIG[tier];
                  return (
                    <Card key={tier} className="border-border/50">
                      <CardContent className="py-3 px-4">
                        <p className="font-medium text-sm">
                          {config.label} Teaching
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Student: {config.studentXpRange[0]}-
                          {config.studentXpRange[1]} XP/day • Teacher:{" "}
                          {config.teacherXpRange[0]}-{config.teacherXpRange[1]}{" "}
                          XP/day •{config.maxStudents} student
                          {config.maxStudents > 1 ? "s" : ""} max
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Requires skill level {config.minSkillLevel}+ to teach
                        </p>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground mt-4">
                <Info className="h-3 w-3 inline mr-1" />
                University awards 15-95 XP/day. Teaching surpasses that at every
                tier!
              </p>
            </div>
          </CardContent>
        </Card>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      title="Teaching"
      subtitle="Teach your skills to friends — both of you earn XP!"
      icon={GraduationCap}
      backTo="/hub/career"
      headerActions={
        <Badge variant="outline" className="text-xs capitalize">
          {teachingTier} Tier
        </Badge>
      }
    >
      {sessionsError && <Card role="alert"><CardContent className="py-3 text-sm text-destructive">
        Could not load teaching sessions: {sessionsError}
      </CardContent></Card>}
      {/* Tier stats card */}
      {tierConfig && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="py-4">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-center">
              <div>
                <p className="text-xs text-muted-foreground">Student XP/day</p>
                <p className="font-bold text-primary">
                  {tierConfig.studentXpRange[0]}-{tierConfig.studentXpRange[1]}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Teacher XP/day</p>
                <p className="font-bold text-primary">
                  {tierConfig.teacherXpRange[0]}-{tierConfig.teacherXpRange[1]}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Min Skill Level</p>
                <p className="font-bold">{tierConfig.minSkillLevel}+</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Max Students</p>
                <p className="font-bold">{tierConfig.maxStudents}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Active / Max</p>
                <p
                  className={`font-bold ${activeTeachingCount >= tierConfig.maxStudents ? "text-destructive" : ""}`}
                >
                  {activeTeachingCount} / {tierConfig.maxStudents}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={sectionTab} onValueChange={setSectionTab} className="space-y-3">
        <SummaryTabsList label="Teaching sections" className="grid-cols-2 lg:grid-cols-4">
          <SummaryTab tab="teach" title="Teach" icon={BookOpen} description="Start a lesson" />
          <SummaryTab tab="invites" title="Invites" icon={Mail} value={pendingSessions.length} description="Waiting for a reply" />
          <SummaryTab tab="active" title="Active" icon={Users} value={activeSessions.length} description="Lessons in progress" />
          <SummaryTab tab="history" title="History" icon={Clock} value={completedSessions.length} description="Finished lessons" />
        </SummaryTabsList>

        <TabsContent value="invites">{invitationCards}</TabsContent>

        {/* ===== TEACH TAB ===== */}
        <TabsContent value="teach">
          <Card>
            <CardHeader>
              <CardTitle>Request a Teaching Session</CardTitle>
              <CardDescription>
                Invite a friend to a lesson. They must accept before daily one-hour
                calendar blocks are booked. XP is awarded only after the final lesson.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading || friendsLoading ? (
                <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Loading...</span>
                </div>
              ) : teachableSkills.length === 0 ? (
                <div className="text-center py-6">
                  <AlertTriangle className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
                  <p className="text-muted-foreground">
                    No skills high enough to teach (need level{" "}
                    {tierConfig?.minSkillLevel ?? 5}+). Level up your skills to
                    start teaching!
                  </p>
                </div>
              ) : (
                <>
                  {/* Skill selector */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium">
                      Skill to Teach
                    </label>
                    <Select
                      value={selectedSkill}
                      onValueChange={setSelectedSkill}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a skill..." />
                      </SelectTrigger>
                      <SelectContent>
                        {teachableSkills.map(({ slug, level }) => (
                          <SelectItem key={slug} value={slug}>
                            {getSkillName(slug)} (Lv. {level})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Friend selector */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium">
                      Friend to Teach
                    </label>
                    <Select
                      value={selectedFriend}
                      onValueChange={setSelectedFriend}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a friend..." />
                      </SelectTrigger>
                      <SelectContent>
                        {friendList.length === 0 ? (
                          <SelectItem value="none" disabled>
                            No friends found — add friends first!
                          </SelectItem>
                        ) : (
                          friendList.map((friend) => (
                            <SelectItem key={friend.id} value={friend.id}>
                              {friend.display_name || friend.username}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Duration selector */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Duration</label>
                    <Select
                      value={selectedDuration}
                      onValueChange={setSelectedDuration}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 5, 7].map((d) => (
                          <SelectItem key={d} value={String(d)}>
                            {d} {d === 1 ? "day" : "days"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* XP Preview */}
                  {xpPreview && selectedSkill && (
                    <Card className="border-border/50 bg-muted/30">
                      <CardContent className="py-3">
                        <p className="text-sm font-medium mb-1">
                          Estimated XP on completion ({selectedDuration} days)
                        </p>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <span className="text-muted-foreground">
                              Student earns:
                            </span>
                            {""}
                            <span className="font-semibold text-primary">
                              {xpPreview.studentXpPerDay *
                                parseInt(selectedDuration)}{" "}
                              XP
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {" "}
                              ({xpPreview.studentXpPerDay}/day)
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">
                              You earn:
                            </span>
                            {""}
                            <span className="font-semibold text-primary">
                              {xpPreview.teacherXpPerDay *
                                parseInt(selectedDuration)}{" "}
                              XP
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {" "}
                              ({xpPreview.teacherXpPerDay}/day)
                            </span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Validation error display */}
                  {preValidation && !preValidation.valid && (
                    <div className="flex items-center gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-md">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                      <span>{preValidation.error}</span>
                    </div>
                  )}

                  <Button
                    onClick={handleStartSession}
                    disabled={
                      !selectedSkill ||
                      !selectedFriend ||
                      isStarting ||
                      (preValidation !== null && !preValidation.valid)
                    }
                    className="w-full"
                  >
                    {isStarting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Starting...
                      </>
                    ) : (
                      "Send Teaching Invitation"
                    )}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ===== ACTIVE SESSIONS TAB ===== */}
        <TabsContent value="active">
          <div className="space-y-3">
            {activeSessions.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  <Users className="h-10 w-10 mx-auto mb-3 opacity-50" />
                  <p>No active teaching sessions.</p>
                  <p className="text-xs mt-1">Send an invitation from the Teach tab.</p>
                </CardContent>
              </Card>
            ) : (
              activeSessions.map((session) => {
                const sessionProgress = getSessionProgress(session);
                const timeRemaining = getTimeRemaining(session);

                return (
                  <Card key={session.id}>
                    <CardContent className="py-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium">
                              {getSkillName(session.skill_slug)}
                            </p>
                            {getRoleBadge(session, profileId)}
                          </div>
                          <p className="text-sm text-muted-foreground mt-0.5">
                            {getProfileName(session.teacher_profile_id)} →{" "}
                            {getProfileName(session.student_profile_id)}
                          </p>
                        </div>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive flex-shrink-0"
                              disabled={cancellingId === session.id}
                            >
                              {cancellingId === session.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <XCircle className="h-4 w-4" />
                              )}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                Cancel Teaching Session?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                This cancels the remaining lessons for{" "}
                                {getSkillName(session.skill_slug)}. XP is only awarded
                                after the entire lesson series completes.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>
                                Keep Session
                              </AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => handleCancelSession(session.id)}
                              >
                                Cancel Session
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>

                      {/* Progress bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{session.session_duration_days}d session</span>
                          <span>{timeRemaining}</span>
                        </div>
                        <Progress value={sessionProgress} className="h-2" />
                      </div>

                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span>XP awards are granted after confirmed completion, not during booking.</span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>

        {/* ===== HISTORY TAB ===== */}
        <TabsContent value="history">
          <div className="space-y-3">
            {completedSessions.length === 0 &&
            cancelledSessions.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-muted-foreground">
                  <Clock className="h-10 w-10 mx-auto mb-3 opacity-50" />
                  <p>No completed teaching sessions yet.</p>
                </CardContent>
              </Card>
            ) : (
              <>
                {completedSessions.map((session) => (
                  <Card key={session.id}>
                    <CardContent className="py-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0" />
                            <p className="font-medium">
                              {getSkillName(session.skill_slug)}
                            </p>
                            {getRoleBadge(session, profileId)}
                          </div>
                          <p className="text-sm text-muted-foreground mt-0.5">
                            {getProfileName(session.teacher_profile_id)} →{" "}
                            {getProfileName(session.student_profile_id)}
                          </p>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <div className="flex items-center gap-1 text-sm">
                            <Star className="h-3 w-3 text-warning" />
                            <span>
                              +{session.student_xp_earned} / +
                              {session.teacher_xp_earned} XP
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {session.session_duration_days} days
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}

                {cancelledSessions.length > 0 && (
                  <>
                    <p className="text-xs text-muted-foreground pt-2">
                      Cancelled
                    </p>
                    {cancelledSessions.map((session) => (
                      <Card key={session.id} className="opacity-60">
                        <CardContent className="py-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <XCircle className="h-4 w-4 text-destructive flex-shrink-0" />
                              <p className="text-sm">
                                {getSkillName(session.skill_slug)}
                              </p>
                            </div>
                            <Badge variant="outline" className="text-xs">
                              Cancelled
                            </Badge>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </>
                )}
              </>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
}

export default function Teaching() {
  return (
    <SkillSystemProvider>
      <TeachingInner />
    </SkillSystemProvider>
  );
}
