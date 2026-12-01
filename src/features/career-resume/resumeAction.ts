export interface ReturnContext {
  kind: "hidden" | "returning" | "established";
  today: string;
  previous_day: string | null;
}

export interface ResumeSnapshot {
  upcoming: { title: string; scheduled_start: string } | null;
  project: { title: string; status: string } | null;
  draftSong: { title: string } | null;
}

export function chooseResumeAction(snapshot: ResumeSnapshot, now = Date.now()) {
  const upcoming = snapshot.upcoming;
  const imminent = upcoming && Date.parse(upcoming.scheduled_start) >= now
    && Date.parse(upcoming.scheduled_start) <= now + 24 * 60 * 60 * 1000;
  if (imminent) return { title: "Check your next activity", detail: upcoming.title, href: "/schedule", cta: "Open schedule" };
  if (snapshot.project) return {
    title: snapshot.project.status === "completed" ? "Review your finished project" : "Continue your songwriting",
    detail: snapshot.project.title, href: "/songwriting", cta: "Open songwriting",
  };
  if (snapshot.draftSong) return { title: "Take your song to the studio", detail: snapshot.draftSong.title, href: "/recording-studio", cta: "Open recording studio" };
  if (upcoming && Date.parse(upcoming.scheduled_start) >= now) return { title: "Check your next activity", detail: upcoming.title, href: "/schedule", cta: "Open schedule" };
  return { title: "Find your next career step", detail: "Review your music, schedule and career options.", href: "/music", cta: "Open music hub" };
}

export function resumeDismissKey(userId: string, today: string): string {
  return `rockmundo:career-resume:${userId}:${today}`;
}
