import { FestivalChatChannel } from "@/components/chat/FestivalChatChannel";
import { uiV2Class } from "@/config/uiV2";
import "@/components/fm/ui-v2.css";
import { useResponsiveViewport } from "@/mobile/hooks/useResponsiveViewport";
import { CareerLevelIndicator } from "@/features/progression/CareerLevelIndicator";
import { type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BugReportButton } from "@/components/bug-report/BugReportButton";
import { useLeaveFestivalEarly } from "./useFestivalAttendance";
import type { FestivalPlayerAttendance } from "./festivalAttendance";
import { FestivalModeActivityHub } from "./FestivalModeActivityHub";
import { FestivalModeMoments } from "./FestivalModeMoments";
import { FestivalModeMyDay } from "./FestivalModeMyDay";
import { FestivalModeRewards } from "./FestivalModeRewards";
import { FestivalModeStageSchedule } from "./FestivalModeStageSchedule";
import { isFestivalModeSupportPath } from "./festivalModeRouting";

export type FestivalModeSection = "home" | "my-day" | "stages" | "food-drink" | "activities" | "moments" | "rewards" | "chat";

const festivalSections: Array<{ id: FestivalModeSection; label: string; mobileLabel: string }> = [
  { id: "home", label: "Festival Home", mobileLabel: "Home" },
  { id: "my-day", label: "My Day", mobileLabel: "My Day" },
  { id: "stages", label: "Stages", mobileLabel: "Stages" },
  { id: "food-drink", label: "Food & Drink", mobileLabel: "Food" },
  { id: "activities", label: "Activities", mobileLabel: "Do" },
  { id: "chat", label: "Festival Chat", mobileLabel: "Chat" },
  { id: "moments", label: "Moments", mobileLabel: "Moments" },
  { id: "rewards", label: "Rewards & memories", mobileLabel: "Rewards" },
];

const supportLinks = [
  { to: "/inbox", label: "Inbox" },
  { to: "/settings/safety/reports", label: "Safety & reports" },
  { to: "/settings/privacy/blocked-players", label: "Blocked players" },
] as const;

const FestivalHeader = ({ attendance, leavePending, onLeave }: { attendance: FestivalPlayerAttendance; leavePending: boolean; onLeave: () => void }) => (
  <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
    <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-3 md:px-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={uiV2Class ? "bg-primary text-primary-foreground" : "bg-fuchsia-700"}>Festival Mode</Badge>
          <span className="truncate font-semibold">{attendance.festivalName}</span>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          Wristband active · {attendance.ticketType.replaceAll("_", " ")}{attendance.includesCamping ? " · Camping" : ""}{attendance.includesVipArea ? " · VIP" : ""}
        </p>
      </div>
      <CareerLevelIndicator />
      <AlertDialog key={attendance.id}>
        <AlertDialogTrigger asChild>
          <Button variant="outline" size="sm" disabled={leavePending}>{leavePending ? "Leaving…" : "Leave festival"}</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {attendance.festivalName} early?</AlertDialogTitle>
            <AlertDialogDescription>Festival Mode will end immediately. You will lose access to the remaining activities at this festival.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay at festival</AlertDialogCancel>
            <AlertDialogAction disabled={leavePending} onClick={onLeave}>Leave festival</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  </header>
);

const SupportLinks = ({ pathname, compact = false }: { pathname: string; compact?: boolean }) => (
  <div className={compact ? "flex flex-wrap gap-2" : "space-y-1"} aria-label="Account and support">
    {supportLinks.map((item) => {
      const active = pathname === item.to || pathname.startsWith(`${item.to}/`);
      return (
        <Link key={item.to} to={item.to} aria-current={active ? "page" : undefined} className={[
          compact ? "inline-flex min-h-11 items-center rounded-md border px-3 text-xs font-medium" : "block rounded-lg px-3 py-2 text-sm transition",
          active ? "bg-primary text-primary-foreground" : "hover:bg-muted",
        ].join(" ")}>{item.label}</Link>
      );
    })}
  </div>
);

export const FestivalModeShell = ({ attendance, children, supportContent, isMobile }: { attendance: FestivalPlayerAttendance; children: ReactNode; supportContent?: ReactNode; isMobile: boolean }) => {
  useResponsiveViewport(Boolean(uiV2Class));
  const leaveEarly = useLeaveFestivalEarly();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = festivalSections.find(section => section.id === searchParams.get("festivalTab"))?.id ?? "home";
  const supportRoute = isFestivalModeSupportPath(location.pathname);

  const confirmLeave = () => {
    if (!leaveEarly.isPending) leaveEarly.mutate({ attendanceId: attendance.id });
  };

  const selectFestivalSection = (section: FestivalModeSection) => {
    const next = new URLSearchParams(supportRoute ? undefined : searchParams);
    next.set("festivalTab", section);
    if (supportRoute) navigate(`/home?${next.toString()}`, { replace: false });
    else setSearchParams(next);
  };

  const festivalContent = (() => {
    switch (activeSection) {
      case "my-day": return <FestivalModeMyDay attendance={attendance} />;
      case "stages": return <FestivalModeStageSchedule attendance={attendance} />;
      case "food-drink": return <FestivalModeActivityHub attendance={attendance} kind="food-drink" />;
      case "activities": return <FestivalModeActivityHub attendance={attendance} kind="activities" />;
      case "chat": return <div className="flex h-[min(620px,65dvh)] min-h-[300px] flex-col overflow-hidden rounded-xl border bg-card"><FestivalChatChannel editionId={attendance.festivalEditionId} /></div>;
      case "moments": return <FestivalModeMoments attendance={attendance} />;
      case "rewards": return <FestivalModeRewards attendance={attendance} />;
      default: return children;
    }
  })();
  const content = supportRoute && supportContent ? supportContent : festivalContent;

  if (isMobile) {
    return (
      <div data-festival-mode="true" data-festival-mode-device="mobile" className={uiV2Class ? `${uiV2Class} rm-festival-mobile flex min-h-0 min-w-0 flex-col bg-background text-foreground` : "rm-mobile min-h-[100dvh] bg-background text-foreground"}>
        <FestivalHeader attendance={attendance} leavePending={leaveEarly.isPending} onLeave={confirmLeave} />
        <main id="festival-main-content" tabIndex={uiV2Class ? -1 : undefined} className={uiV2Class ? "mx-auto w-full max-w-3xl min-h-0 min-w-0 flex-1 overflow-y-auto space-y-3 p-3" : "mx-auto max-w-3xl space-y-3 px-3 pb-32 pt-3"}>
          <div className="rounded-xl border bg-card p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Account & support</p>
            <SupportLinks pathname={location.pathname} compact />
          </div>
          {leaveEarly.isError && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{leaveEarly.error.message.replaceAll("_", " ")}</p>}
          {content}
        </main>
        <nav aria-label="Festival navigation" className={uiV2Class ? "rm-festival-nav shrink-0 min-w-0 overflow-x-auto border-t bg-card px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2" : "fixed inset-x-0 bottom-0 z-50 overflow-x-auto border-t bg-background/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur"}>
          <div className="mx-auto flex min-w-max max-w-3xl gap-1">
            {festivalSections.map((section) => {
              const isCurrent = !supportRoute && section.id === activeSection;
              return <button key={section.id} type="button" aria-current={isCurrent ? "page" : undefined} onClick={() => selectFestivalSection(section.id)} className={[uiV2Class ? "min-h-11 min-w-[62px] rounded-md px-2 py-2 text-center text-xs font-medium" : "min-w-[62px] rounded-lg px-2 py-2 text-center text-[11px] font-medium transition", isCurrent ? "bg-primary text-primary-foreground" : "hover:bg-muted"].join(" ")}>{section.mobileLabel}</button>;
            })}
          </div>
        </nav>
        <BugReportButton />
      </div>
    );
  }

  return (
    <div data-festival-mode="true" data-festival-mode-device="desktop" className={uiV2Class ? `${uiV2Class} min-h-[100dvh] min-w-0 bg-background text-foreground` : "min-h-[100dvh] bg-background text-foreground"}>
      <FestivalHeader attendance={attendance} leavePending={leaveEarly.isPending} onLeave={confirmLeave} />
      <div className="mx-auto grid max-w-7xl gap-4 p-5 md:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label="Festival navigation" className="self-start rounded-xl border bg-card p-2">
          <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Festival</p>
          <div className="space-y-1">
            {festivalSections.map((section) => {
              const isCurrent = !supportRoute && section.id === activeSection;
              return <button key={section.id} type="button" aria-current={isCurrent ? "page" : undefined} onClick={() => selectFestivalSection(section.id)} className={["block w-full rounded-lg px-3 py-2 text-left text-sm transition", isCurrent ? "bg-primary text-primary-foreground" : "hover:bg-muted"].join(" ")}>{section.label}</button>;
            })}
          </div>
          <div className="my-3 border-t" />
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Account & support</p>
          <SupportLinks pathname={location.pathname} />
          <div className="my-3 border-t" />
          <p className="mt-3 px-3 text-xs text-muted-foreground">While checked in, normal RockMundo gameplay navigation is intentionally unavailable.</p>
        </nav>
        <main id="festival-main-content" className="min-w-0">
          {leaveEarly.isError && <p role="alert" className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{leaveEarly.error.message.replaceAll("_", " ")}</p>}
          {content}
        </main>
      </div>
      <BugReportButton />
    </div>
  );
};

export default FestivalModeShell;
