import { useActiveProfile } from "@/hooks/useActiveProfile";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { uiV2Class } from "@/config/uiV2";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { usePlayerChildren, useChildRequests } from "@/hooks/useChildPlanning";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Baby,
  Heart,
  BookOpen,
  Utensils,
  Moon,
  Smile,
  FileText,
  Clock,
  ArrowLeft,
  Filter,
  Users,
  GraduationCap,
  Star,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import {
  useChildrenSchoolEvents,
  useAutoGenerateMilestones,
} from "@/hooks/useChildSchoolEvents";

type TimelineItem = {
  id: string;
  at: string;
  kind: "request" | "interaction" | "school";
  childId?: string;
  childName?: string;
  requestId?: string;
  eventType: string;
  resultingStatus?: string | null;
  note?: string | null;
  pathway?: string;
  rating?: number;
  subject?: string | null;
  teacherName?: string | null;
};

const interactionIcon = (type: string) => {
  switch (type) {
    case "feed":
      return Utensils;
    case "play":
      return Smile;
    case "teach_skill":
    case "teach":
      return BookOpen;
    case "nap":
    case "sleep":
      return Moon;
    case "affection":
    case "hug":
      return Heart;
    default:
      return FileText;
  }
};

const requestColor = (type: string) => {
  if (type.includes("accepted") || type === "child_arrived")
    return "text-social-loyalty";
  if (type.includes("denied") || type.includes("rejected"))
    return "text-destructive";
  return "text-muted-foreground";
};

// Scope is"all"| child:<id> | request:<id>
type Scope = string;

export default function FamilyTimeline() {
  const { profileId, isLoading, error } = useActiveProfile();
  if (isLoading) return <p role="status">Loading character…</p>;
  if (!profileId || error) return <p role="alert">Select a character to view family history.</p>;
  return <Timeline key={profileId} profileId={profileId} />;
}

function Timeline({ profileId }: { profileId: string }) {
  const family = usePlayerChildren(profileId);
  const requests = useChildRequests(profileId);

  const { data: children = [] } = family;
  const { data: activeRequests = [] } = requests;
  const childIds = useMemo(() => children.map((c) => c.id), [children]);

  // Pull all child_request_events for any request connected to this player
  const history = useQuery({
    queryKey: ["family-timeline-requests", profileId],
    enabled: !!profileId,
    queryFn: async () => {
      if (!profileId) return [];
      const { data: requests, error: requestsError } = await supabase
        .from("child_requests")
        .select("id, pathway")
        .or(`parent_a_id.eq.${profileId},parent_b_id.eq.${profileId}`);
      if (requestsError) throw requestsError;
      const reqRows = requests ?? [];
      if (reqRows.length === 0) return [];
      const ids = reqRows.map((r) => r.id);
      const pathwayById = new Map(reqRows.map((r) => [r.id, r.pathway]));

      const { data: events, error } = await supabase
        .from("child_request_events")
        .select("*")
        .in("request_id", ids)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (events ?? []).map((ev) => ({
        ...ev,
        pathway: pathwayById.get(ev.request_id),
      }));
    },
  });

  const care = useQuery({
    queryKey: ["family-timeline-interactions", childIds.join(","), profileId],
    enabled: childIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("child_interactions")
        .select("id, child_id, created_at, interaction_type, notes")
        .in("child_id", childIds)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });

  const school = useChildrenSchoolEvents(childIds, profileId);
  const { data: requestEvents = [] } = history;
  const { data: interactions = [] } = care;
  const { data: schoolEvents = [] } = school;
  useAutoGenerateMilestones(family.isError ? [] : childIds);

  const childById = useMemo(() => {
    const m = new Map<string, { name: string; surname: string }>();
    for (const c of children) m.set(c.id, { name: c.name, surname: c.surname });
    return m;
  }, [children]);

  // Smart default scope:
  // 1) An adoption request currently in progress (pending/accepted, not yet completed)
  // 2) Else the most recently updated child
  // 3) Else "all"
  const defaultScope: Scope = useMemo(() => {
    const linkedRequestIds = new Set(
      children.map((c) => c.child_request_id).filter((x): x is string => !!x),
    );
    const inProgressAdoption = activeRequests.find(
      (r) => r.pathway === "adoption" && !linkedRequestIds.has(r.id),
    );
    if (inProgressAdoption) return `request:${inProgressAdoption.id}`;
    const inProgressBio = activeRequests.find(
      (r) => !linkedRequestIds.has(r.id),
    );
    if (inProgressBio) return `request:${inProgressBio.id}`;
    if (children[0]) return `child:${children[0].id}`;
    return "all";
  }, [activeRequests, children]);

  const [scope, setScope] = useState<Scope>("all");
  const [scopeTouched, setScopeTouched] = useState(false);
  useEffect(() => {
    if (!scopeTouched) setScope(defaultScope);
  }, [defaultScope, scopeTouched]);

  const [filter, setFilter] = useState<
    "all" | "adoption" | "interactions" | "milestones" | "school"
  >("all");

  const items: TimelineItem[] = useMemo(() => {
    const reqItems: TimelineItem[] = requestEvents.map((ev) => ({
      id: `req-${ev.id}`,
      at: ev.created_at,
      kind: "request",
      requestId: ev.request_id,
      eventType: ev.event_type,
      resultingStatus: ev.resulting_status,
      note: ev.note,
      pathway: ev.pathway,
    }));
    const intItems: TimelineItem[] = interactions.map((ev) => {
      const child = childById.get(ev.child_id);
      return {
        id: `int-${ev.id}`,
        at: ev.created_at,
        kind: "interaction",
        childId: ev.child_id,
        childName: child ? `${child.name} ${child.surname}` : "Child",
        eventType: ev.interaction_type,
        note: ev.notes,
      };
    });
    const schoolItems: TimelineItem[] = schoolEvents.map((ev) => {
      const child = childById.get(ev.child_id);
      return {
        id: `sch-${ev.id}`,
        at: ev.occurred_at ?? ev.created_at,
        kind: "school",
        childId: ev.child_id,
        childName: child ? `${child.name} ${child.surname}` : "Child",
        eventType: ev.event_type ?? "parent_teacher_day",
        note: ev.notes,
        rating: ev.rating,
        subject: ev.subject,
        teacherName: ev.teacher_name,
      };
    });
    let merged = [...reqItems, ...intItems, ...schoolItems].sort((a, b) =>
      b.at.localeCompare(a.at),
    );

    // Apply scope filter
    if (scope.startsWith("child:")) {
      const cid = scope.slice("child:".length);
      const child = children.find((c) => c.id === cid);
      const linkedReq = child?.child_request_id ?? null;
      merged = merged.filter(
        (i) =>
          ((i.kind === "interaction" || i.kind === "school") &&
            i.childId === cid) ||
          (i.kind === "request" && linkedReq && i.requestId === linkedReq),
      );
    } else if (scope.startsWith("request:")) {
      const rid = scope.slice("request:".length);
      merged = merged.filter(
        (i) => i.kind === "request" && i.requestId === rid,
      );
    }

    if (filter === "adoption")
      merged = merged.filter(
        (i) => i.kind === "request" && i.pathway === "adoption",
      );
    if (filter === "milestones")
      merged = merged.filter((i) => i.kind === "request");
    if (filter === "interactions")
      merged = merged.filter((i) => i.kind === "interaction");
    if (filter === "school") merged = merged.filter((i) => i.kind === "school");
    return merged;
  }, [
    requestEvents,
    interactions,
    schoolEvents,
    childById,
    filter,
    scope,
    children,
  ]);

  // Group items by day for nicer headings
  const grouped = useMemo(() => {
    const map = new Map<string, TimelineItem[]>();
    for (const it of items) {
      const key = format(new Date(it.at), "yyyy-MM-dd");
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(it);
    }
    return Array.from(map.entries());
  }, [items]);

  const linkedRequestIds = useMemo(
    () =>
      new Set(
        children.map((c) => c.child_request_id).filter((x): x is string => !!x),
      ),
    [children],
  );
  const pendingScopeRequests = useMemo(
    () => activeRequests.filter((r) => !linkedRequestIds.has(r.id)),
    [activeRequests, linkedRequestIds],
  );

  const scopeLabel = useMemo(() => {
    if (scope === "all") return "All family activity";
    if (scope.startsWith("child:")) {
      const c = children.find((x) => x.id === scope.slice(6));
      return c ? `${c.name} ${c.surname}` : "Child";
    }
    if (scope.startsWith("request:")) {
      const r = activeRequests.find((x) => x.id === scope.slice(8));
      return r
        ? `${r.pathway === "adoption" ? "Adoption" : "Pregnancy"} in progress`
        : "Request";
    }
    return "All";
  }, [scope, children, activeRequests]);

  const sources = [family, requests, history, care, school];
  const failed = sources.filter(source => source.isError);
  const loading = sources.some(source => source.isLoading);
  return (
    <div className={uiV2Class ? "rm-ui-v2 mx-auto max-w-3xl space-y-3 p-3 text-fm-fg [overflow-wrap:anywhere]" : "container mx-auto max-w-3xl p-4 space-y-4"}>
      {uiV2Class ? <PageHeader title="Family timeline" icon={Clock} backTo="/social/relationships?tab=legacy" backLabel="Family"
        subtitle="Review adoption milestones, care and school events." /> :
      <div className="flex items-center gap-2">
        <Button asChild size="sm" variant="ghost">
          <Link to="/social/relationships?tab=legacy">
            <ArrowLeft className="h-4 w-4 mr-1" /> Family
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Clock className="h-5 w-5 text-social-loyalty" /> Family Timeline
          </h1>
          <p className="text-xs text-muted-foreground">
            Adoption milestones and parenting interactions in chronological
            order.
          </p>
        </div>
      </div>}
      {loading && <Skeleton className="h-16 w-full" role="status" aria-label="Loading family timeline" />}
      {failed.length > 0 && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
        Some family history is unavailable.
        <Button variant="outline" onClick={() => failed.forEach(source => void source.refetch())}>Retry</Button>
      </div>}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Users className="h-3.5 w-3.5" /> Scope
            <Badge variant="secondary" className="text-[10px] h-4 px-1.5 ml-1">
              {scopeLabel}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2">
            <Select
              value={scope}
              onValueChange={(v) => {
                setScope(v);
                setScopeTouched(true);
              }}
            >
              <SelectTrigger aria-label="Family member or request" className={uiV2Class ? "h-10 min-w-0 text-sm" : "h-8 text-xs"}>
                <SelectValue placeholder="Select scope" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All family activity</SelectItem>
                {pendingScopeRequests.length > 0 &&
                  pendingScopeRequests.map((r) => (
                    <SelectItem key={r.id} value={`request:${r.id}`}>
                      {r.pathway === "adoption"
                        ? "Adoption in progress"
                        : "Pregnancy in progress"}
                      {r.agency ? ` · ${r.agency}` : ""}
                    </SelectItem>
                  ))}
                {children.map((c) => (
                  <SelectItem key={c.id} value={`child:${c.id}`}>
                    {c.name} {c.surname} · age {c.current_age}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {scopeTouched && scope !== defaultScope && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-[11px]"
                onClick={() => {
                  setScope(defaultScope);
                  setScopeTouched(false);
                }}
              >
                Reset
              </Button>
            )}
          </div>
          {!uiV2Class && (pendingScopeRequests.length > 0 || children.length > 0) && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Button
                size="sm"
                variant={scope === "all" ? "default" : "outline"}
                className="h-6 text-[10px] px-2"
                onClick={() => {
                  setScope("all");
                  setScopeTouched(true);
                }}
              >
                All
              </Button>
              {pendingScopeRequests.slice(0, 3).map((r) => (
                <Button
                  key={r.id}
                  size="sm"
                  variant={scope === `request:${r.id}` ? "default" : "outline"}
                  className="h-6 text-[10px] px-2"
                  onClick={() => {
                    setScope(`request:${r.id}`);
                    setScopeTouched(true);
                  }}
                >
                  {r.pathway === "adoption" ? "Adoption" : "Pregnancy"} ●
                </Button>
              ))}
              {children.slice(0, 4).map((c) => (
                <Button
                  key={c.id}
                  size="sm"
                  variant={scope === `child:${c.id}` ? "default" : "outline"}
                  className="h-6 text-[10px] px-2"
                  onClick={() => {
                    setScope(`child:${c.id}`);
                    setScopeTouched(true);
                  }}
                >
                  {c.name}
                </Button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Filter className="h-3.5 w-3.5" /> Filter
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          {(
            ["all", "milestones", "adoption", "interactions", "school"] as const
          ).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? "default" : "outline"}
              aria-pressed={filter === f}
              className={uiV2Class ? "h-10 text-xs capitalize" : "h-7 text-[11px] capitalize"}
              onClick={() => setFilter(f)}
            >
              {f}
            </Button>
          ))}
        </CardContent>
      </Card>

      {!loading && failed.length === 0 && grouped.length === 0 && (uiV2Class ?
        <EmptyState icon={Clock} title="No events yet" description="Try another filter or check back after a family activity." /> :
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            <Clock className="h-8 w-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No events yet</p>
            <p className="text-xs mt-1">
              Adoption milestones and child care actions will appear here.
            </p>
          </CardContent>
        </Card>
      )}

      {grouped.map(([day, dayItems]) => (
        <div key={day} className="space-y-2">
          <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm py-1">
            <p className="text-[11px] font-semibold text-muted-foreground">
              {format(new Date(day), "EEEE, MMM d, yyyy")}
            </p>
          </div>
          <div className="relative space-y-2 border-l-2 border-border/50 ml-2 pl-4">
            {dayItems.map((item) => {
              const Icon =
                item.kind === "interaction"
                  ? interactionIcon(item.eventType)
                  : item.kind === "school"
                    ? GraduationCap
                    : Baby;
              const colorClass =
                item.kind === "request"
                  ? requestColor(item.eventType)
                  : item.kind === "school"
                    ? "text-social-chemistry"
                    : "text-social-chemistry";
              return (
                <div key={item.id} className="relative">
                  <div className="absolute -left-[22px] top-1 h-3 w-3 rounded-full bg-background border-2 border-border" />
                  <Card className="border-border/50">
                    <CardContent className="p-3">
                      <div className="flex items-start gap-2">
                        <Icon className={`h-4 w-4 mt-0.5 ${colorClass}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-semibold capitalize">
                              {item.kind === "school"
                                ? item.eventType === "parent_teacher_day"
                                  ? "Parent-Teacher Day"
                                  : item.eventType === "stage_started"
                                    ? "Stage Started"
                                    : item.eventType === "report_card"
                                      ? "Report Card"
                                      : item.eventType === "graduation"
                                        ? "Graduation 🎓"
                                        : item.eventType.replace(/_/g, "")
                                : item.eventType.replace(/_/g, "")}
                            </p>
                            {item.kind === "school" &&
                              (item.eventType === "stage_started" ||
                                item.eventType === "graduation") && (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] h-4 px-1 border-social-chemistry/40 text-social-chemistry"
                                >
                                  Milestone
                                </Badge>
                              )}
                            {item.kind === "request" && item.pathway && (
                              <Badge
                                variant="outline"
                                className="text-[9px] h-4 px-1 capitalize"
                              >
                                {item.pathway}
                              </Badge>
                            )}
                            {(item.kind === "interaction" ||
                              item.kind === "school") &&
                              item.childName && (
                                <Badge
                                  variant="secondary"
                                  className="text-[9px] h-4 px-1"
                                >
                                  {item.childName}
                                </Badge>
                              )}
                            {item.kind === "school" && item.subject && (
                              <Badge
                                variant="outline"
                                className="text-[9px] h-4 px-1"
                              >
                                {item.subject}
                              </Badge>
                            )}
                            {item.kind === "school" &&
                              typeof item.rating === "number" &&
                              item.rating > 0 &&
                              item.eventType !== "stage_started" &&
                              item.eventType !== "graduation" && (
                                <span className="flex items-center gap-0.5">
                                  {[1, 2, 3, 4, 5].map((n) => (
                                    <Star
                                      key={n}
                                      className={`h-2.5 w-2.5 ${n <= (item.rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
                                    />
                                  ))}
                                </span>
                              )}
                            {item.resultingStatus && (
                              <span className="text-[10px] text-muted-foreground">
                                → {item.resultingStatus}
                              </span>
                            )}
                          </div>
                          {item.kind === "school" && item.teacherName && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              Teacher: {item.teacherName}
                            </p>
                          )}
                          {item.note && (
                            <p className="text-[11px] text-muted-foreground italic mt-1">
                              {item.kind === "school"
                                ? `"${item.note}"`
                                : item.note}
                            </p>
                          )}
                          <p className="text-[10px] text-muted-foreground/70 mt-1">
                            {format(new Date(item.at), "h:mm a")} ·{" "}
                            {formatDistanceToNow(new Date(item.at), {
                              addSuffix: true,
                            })}
                          </p>
                        </div>
                        {item.childId && (
                          <Button
                            asChild
                            size="sm"
                            variant="ghost"
                            className="h-6 text-[10px] px-2"
                          >
                            <Link to={`/family/child/${item.childId}`}>
                              View
                            </Link>
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
