import { useEffect, useRef } from "react";
import { Outlet, useNavigate, Navigate, useLocation } from "react-router-dom";
import CharacterGate from "@/components/CharacterGate";
import NoActiveCharacterGate from "@/components/character/NoActiveCharacterGate";
import { useIsMobileDevice } from "@/hooks/useIsMobileDevice";
import { useAuth } from "@/hooks/use-auth-context";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useGameData } from "@/hooks/useGameData";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import { useGlobalGigExecution } from "@/hooks/useGlobalGigExecution";
import { usePlaytimeTracker } from "@/hooks/usePlaytimeTracker";
import { useAutoMajorEventCompletion } from "@/hooks/useAutoMajorEventCompletion";
import { TutorialTooltip } from "@/components/tutorial/TutorialTooltip";
import { useGameEventNotifications } from "@/hooks/useGameEventNotifications";
import { EventNotificationModal } from "@/components/events/EventNotificationModal";
import { useGigDayReminders } from "@/hooks/useGigDayReminders";
import { useReachMilestoneReminders } from "@/hooks/useReachMilestoneReminders";
import { InterviewModal } from "@/components/pr/InterviewModal";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { MaintenanceBanner } from "@/components/MaintenanceBanner";
import { BirthdayExperience } from "@/components/calendar/BirthdayExperience";
import { FMShell } from "@/components/fm/FMShell";
import { HalloweenLoginAnnouncement } from "@/features/seasonal/HalloweenEventNotice";
import { ChristmasReleaseAnnouncement } from "@/features/seasonal/ChristmasReleaseAnnouncement";
import { LoginProgressRecap } from "@/features/progression/LoginProgressRecap";
import { MobileShell } from "@/mobile/shell/MobileShell";
import { getMobileBridgeTarget } from "@/mobile/routeBridge";
import { DesktopOnlyGate } from "@/components/DesktopOnlyGate";
import { hasGigViewerDemoTestAccess } from "@/lib/gigViewerDemoTestAccess";
import { hasLuthieryWorkbenchDemoTestAccess } from "@/lib/luthieryWorkbenchDemoTestAccess";
import { useMyFestivalAttendance } from "@/features/festival-company/attendance/useFestivalAttendance";
import { FestivalModeShell } from "@/features/festival-company/attendance/FestivalModeShell";
import { FestivalModeHome } from "@/features/festival-company/attendance/FestivalModeHome";
import {
  clearFestivalModeReturnPath,
  isFestivalModeSupportPath,
  readFestivalModeReturnPath,
  rememberFestivalModeReturnPath,
} from "@/features/festival-company/attendance/festivalModeRouting";

const Layout = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { profile, loading: dataLoading, error: profileError } = useGameData();
  const { profileId } = useActiveProfile();
  const isMobile = useIsMobileDevice();
  const location = useLocation();
  const {
    data: festivalAttendance = [],
    isLoading: festivalAttendanceLoading,
    isError: festivalAttendanceError,
  } = useMyFestivalAttendance(Boolean(user && profileId));
  const activeFestivalAttendance = festivalAttendance.find((attendance) => attendance.status === "attending");
  const festivalSupportRoute = isFestivalModeSupportPath(location.pathname);
  const wasFestivalModeRef = useRef(false);

  // Server cron owns periodic gig starts, rehearsal completion, recording completion,
  // and release manufacturing. Do not run those world-simulation loops in every
  // player's browser: they cause repeated network activity and broad query refreshes
  // on every route. Keep only client work that is genuinely session-specific here.
  useGlobalGigExecution(user?.id || null);
  usePlaytimeTracker(profileId || null);
  useAutoMajorEventCompletion(user?.id || null);
  useGameEventNotifications();
  useGigDayReminders();
  useReachMilestoneReminders();

  const devGuestBypass = import.meta.env.DEV;
  const gigViewerDemoTestAccess = hasGigViewerDemoTestAccess(location) || hasLuthieryWorkbenchDemoTestAccess(location);

  useEffect(() => {
    if (!authLoading && !user && !devGuestBypass && !gigViewerDemoTestAccess) {
      navigate("/auth");
    }
  }, [user, authLoading, navigate, devGuestBypass, gigViewerDemoTestAccess]);

  useEffect(() => {
    if (!profileId || festivalAttendanceLoading || festivalAttendanceError) return;

    if (activeFestivalAttendance) {
      if (!wasFestivalModeRef.current) {
        rememberFestivalModeReturnPath(window.sessionStorage, profileId, {
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
        });
        wasFestivalModeRef.current = true;
      }
      return;
    }

    if (!wasFestivalModeRef.current) {
      clearFestivalModeReturnPath(window.sessionStorage, profileId);
      return;
    }

    const returnPath = readFestivalModeReturnPath(window.sessionStorage, profileId) ?? "/home";
    wasFestivalModeRef.current = false;
    clearFestivalModeReturnPath(window.sessionStorage, profileId);

    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    if (currentPath !== returnPath) navigate(returnPath, { replace: true });
  }, [
    activeFestivalAttendance,
    festivalAttendanceError,
    festivalAttendanceLoading,
    location.hash,
    location.pathname,
    location.search,
    navigate,
    profileId,
  ]);

  if (
    authLoading ||
    (dataLoading && user && !profile) ||
    (Boolean(user && profileId) && festivalAttendanceLoading)
  ) {
    return (
      <div className={isMobile ? "rm-mobile flex min-h-[100dvh] items-center justify-center bg-background p-6" : "flex min-h-[100dvh] items-center justify-center bg-gradient-stage p-6"} role="status" aria-live="polite" aria-busy="true">
        <div className="w-full max-w-sm rounded-xl border border-border/60 bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 h-10 w-10 motion-safe:animate-spin rounded-full border-2 border-primary/20 border-t-primary" aria-hidden="true" />
          <p className="text-lg font-oswald text-card-foreground">Loading Rockmundo…</p>
          <p className="mt-2 text-sm text-muted-foreground">{authLoading ? "Checking your session" : dataLoading && !profile ? "Preparing your character" : "Checking your festival attendance"}</p>
        </div>
      </div>
    );
  }

  if (!user && !devGuestBypass && !gigViewerDemoTestAccess) {
    return null;
  }

  if (activeFestivalAttendance) {
    return (
      <FestivalModeShell
        attendance={activeFestivalAttendance}
        isMobile={isMobile}
        supportContent={festivalSupportRoute ? <Outlet /> : undefined}
      >
        <FestivalModeHome attendance={activeFestivalAttendance} />
        <LoginProgressRecap />
        <HalloweenLoginAnnouncement userId={user?.id} profileId={profileId} />
            <ChristmasReleaseAnnouncement userId={user?.id} />
      </FestivalModeShell>
    );
  }

  if (
    festivalAttendanceError &&
    profileId &&
    readFestivalModeReturnPath(window.sessionStorage, profileId)
  ) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background p-6" role="status" aria-live="polite">
        <div className="max-w-md rounded-xl border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Festival Mode</p>
          <h1 className="mt-2 text-xl font-bold">Reconnecting to the festival…</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            We could not confirm your attendee state yet. Normal gameplay stays locked until RockMundo reconnects to the authoritative festival session.
          </p>
        </div>
      </div>
    );
  }

  // The gig-viewer test fixture deliberately renders the desktop viewer at
  // narrow viewport widths to certify its own responsive controls. Keep that
  // one build-time-gated route out of the product mobile shell so the test is
  // measuring the viewer, not mobile route bridging.
  if (isMobile && !gigViewerDemoTestAccess) {
    const bridgeTarget = getMobileBridgeTarget(location.pathname);
    if (bridgeTarget && bridgeTarget !== location.pathname) {
      const target = location.search ? `${bridgeTarget}${bridgeTarget.includes("?") ? "&" : "?"}${location.search.slice(1)}` : bridgeTarget;
      return <Navigate to={target} replace />;
    }
    return (
      <MobileShell>
        <NoActiveCharacterGate>
          <CharacterGate>
            <LoginProgressRecap />
            <BirthdayExperience />
            <HalloweenLoginAnnouncement userId={user?.id} profileId={profileId} />
            <ChristmasReleaseAnnouncement userId={user?.id} />
            <Outlet />
          </CharacterGate>
        </NoActiveCharacterGate>
      </MobileShell>
    );
  }

  return (
    <ConditionalDesktopGate bypass={isMobile || gigViewerDemoTestAccess}>
      <FMShell>
        {profileError && (
          <Alert variant="destructive" className="mb-4 max-w-2xl">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Profile error</AlertTitle>
            <AlertDescription>{profileError}</AlertDescription>
          </Alert>
        )}
        <MaintenanceBanner />
        <NoActiveCharacterGate>
          <CharacterGate>
            <LoginProgressRecap />
            <BirthdayExperience />
            <HalloweenLoginAnnouncement userId={user?.id} profileId={profileId} />
            <ChristmasReleaseAnnouncement userId={user?.id} />
            <Breadcrumbs />
            <Outlet />
          </CharacterGate>
        </NoActiveCharacterGate>
        <TutorialTooltip />
        <EventNotificationModal />
        <InterviewModal />
      </FMShell>
    </ConditionalDesktopGate>
  );
};

const ConditionalDesktopGate = ({ bypass, children }: { bypass: boolean; children: React.ReactNode }) =>
  bypass ? <>{children}</> : <DesktopOnlyGate>{children}</DesktopOnlyGate>;

export default Layout;
