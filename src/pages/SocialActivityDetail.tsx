import { PageHeader } from "@/components/ui/PageHeader";
import { uiV2Class } from "@/config/uiV2";
import { Link, useParams } from "react-router-dom";
import { format } from "date-fns";
import { ArrowLeft, Check, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useActivityClock, useSocialActivity, useSocialActivityActions } from "@/features/social-activities/hooks";
import { useActiveProfile } from "@/hooks/useActiveProfile";

export default function SocialActivityDetail() {
  const { activityId } = useParams();
  const { profileId, isLoading: loadingProfile } = useActiveProfile();
  const { data: activity, isLoading, isError, refetch } = useSocialActivity(activityId);
  const { respond, complete } = useSocialActivityActions();

  const now = useActivityClock(activity ? [activity] : []);

  if (loadingProfile || isLoading) {
    return <Card><CardContent className="p-6 text-sm text-muted-foreground">Loading activity…</CardContent></Card>;
  }

  if (!profileId || isError || !activity) {
    return (
      <Card role="alert">
        <CardHeader>
          <CardTitle>Activity unavailable</CardTitle>
          <CardDescription>Only participants and authorised users can view these details.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void refetch()}>Try again</Button>
          <Button asChild size="sm" variant="ghost"><Link to="/social/activities">Back to activities</Link></Button>
        </CardContent>
      </Card>
    );
  }

  const participants = activity.social_activity_participants ?? [];
  const mine = participants.find((p) => p.profile_id === profileId) ?? null;
  const cost = activity.estimated_cost;
  const isHost = activity.host_player_id === profileId;
  const isOpen = activity.status === "scheduled" && Date.parse(activity.start_at) > now;
  const canRespond = mine?.response === "pending" && isOpen;
  const canComplete = isHost && activity.status === "scheduled" && Date.parse(activity.end_at) <= now;

  return (
    <div className={uiV2Class ? "rm-ui-v2 min-w-0 space-y-3 text-fm-fg [overflow-wrap:anywhere]" : "space-y-4"}>
      {uiV2Class ? <PageHeader backTo="/social/activities" backLabel="Social activities" title={activity.title}
        eyebrow={activity.activity_type.replace(/_/g, " ")} actions={<Badge>{activity.status}</Badge>} /> :
      <Button asChild size="sm" variant="ghost"><Link to="/social/activities"><ArrowLeft className="mr-1 h-4 w-4" />Back to activities</Link></Button>}

      <Card>
        {!uiV2Class && <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle>{activity.title}</CardTitle>
              <CardDescription className="capitalize">{activity.activity_type.replace(/_/g, " ")}</CardDescription>
            </div>
            <Badge variant="outline" className="capitalize">{activity.status}</Badge>
          </div>
        </CardHeader>}
        <CardContent className={uiV2Class ? "space-y-4 p-4 text-sm" : "space-y-4 text-sm"}>
          {activity.status === "completed" && activity.quality && (
            <p className="text-sm font-medium">Outcome · {activity.quality.replace(/_/g, " ")}</p>
          )}
          {activity.description && <p className="text-muted-foreground">{activity.description}</p>}

          <div className="grid gap-2 sm:grid-cols-2">
            <div><span className="text-muted-foreground">Starts: </span>{format(new Date(activity.start_at), "EEE d MMM yyyy, HH:mm")}</div>
            <div><span className="text-muted-foreground">Ends: </span>{format(new Date(activity.end_at), "EEE d MMM yyyy, HH:mm")}</div>
            <div><span className="text-muted-foreground">Duration: </span>{activity.duration_minutes} minutes</div>
            <div><span className="text-muted-foreground">Visibility: </span><span className="capitalize">{activity.visibility.replace(/_/g, " ")}</span></div>
            <div><span className="text-muted-foreground">Cost split: </span><span className="capitalize">{activity.cost_payer.replace(/_/g, " ")}</span></div>
            <div>
              <span className="text-muted-foreground">Cost: </span>
              {cost == null ? "Unavailable" : Number(cost).toLocaleString()}
              {cost != null ? " (estimated)" : ""}
              {cost != null && <span className="text-muted-foreground"> · Currency unspecified</span>}
            </div>
          </div>

          {(canRespond || canComplete || (isHost && isOpen)) && (
            <div className="flex flex-wrap gap-2 border-t pt-3">
              {canRespond && (
                <>
                  <Button size="sm" disabled={respond.isPending} onClick={() => respond.mutate({ activityId: activity.id, response: "accepted" })}>
                    <Check className="mr-1 h-4 w-4" />Accept invitation
                  </Button>
                  <Button size="sm" variant="outline" disabled={respond.isPending} onClick={() => respond.mutate({ activityId: activity.id, response: "declined" })}>
                    <X className="mr-1 h-4 w-4" />Decline
                  </Button>
                </>
              )}
              {canComplete && (
                <Button size="sm" disabled={complete.isPending} onClick={() => complete.mutate(activity.id)}>
                  Complete activity
                </Button>
              )}
              {isHost && isOpen && (
                <Button size="sm" variant="outline" disabled={respond.isPending} onClick={() => respond.mutate({ activityId: activity.id, response: "cancelled" })}>
                  Cancel activity
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Participants</CardTitle>
          <CardDescription>Invitation responses and attendance.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {participants.length === 0 ? (
            <p className="text-sm text-muted-foreground">No participant records are visible to you.</p>
          ) : (
            participants.map((participant) => (
              <div key={participant.profile_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
                <span className="font-medium">
                  {participant.profiles?.display_name ?? participant.profiles?.username ?? "Player"}
                  {participant.profile_id === activity.host_player_id ? " · host" : ""}
                </span>
                <span className="flex flex-wrap gap-2">
                  <Badge variant="secondary" className="capitalize">{participant.response}</Badge>
                  {activity.status === "completed" && (
                    <Badge variant="outline">{participant.attended ? "Attended" : "Did not attend"}</Badge>
                  )}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
