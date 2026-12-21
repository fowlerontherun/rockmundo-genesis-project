import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { useNavigate } from "react-router-dom";
import { 
  Dice5, 
  Guitar, 
  Tv, 
  Disc3, 
  Handshake, 
  DollarSign, 
  Users, 
  Trophy,
  Bell,
  Archive,
  Trash2,
  ChevronRight,
  Circle
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { InboxMessage as InboxMessageType, InboxCategory } from "@/hooks/useInbox";
import { useCollaborationInvites } from "@/hooks/useCollaborationInvites";
import { useGigAbsenceDecision } from "@/hooks/useGigAbsenceDecision";


interface InboxMessageProps {
  message: InboxMessageType;
  onMarkAsRead: (id: string) => void;
  onArchive: (id: string) => void;
  onDelete: (id: string) => void;
}

const categoryConfig: Record<InboxCategory, { icon: typeof Dice5; colorClass: string; label: string }> = {
  random_event: { icon: Dice5, colorClass: "text-yellow-500 bg-yellow-500/10", label: "Event" },
  gig_result: { icon: Guitar, colorClass: "text-green-500 bg-green-500/10", label: "Gig" },
  pr_media: { icon: Tv, colorClass: "text-blue-500 bg-blue-500/10", label: "PR" },
  record_label: { icon: Disc3, colorClass: "text-purple-500 bg-purple-500/10", label: "Label" },
  sponsorship: { icon: Handshake, colorClass: "text-teal-500 bg-teal-500/10", label: "Sponsor" },
  financial: { icon: DollarSign, colorClass: "text-emerald-500 bg-emerald-500/10", label: "Money" },
  social: { icon: Users, colorClass: "text-pink-500 bg-pink-500/10", label: "Social" },
  achievement: { icon: Trophy, colorClass: "text-amber-500 bg-amber-500/10", label: "Achievement" },
  system: { icon: Bell, colorClass: "text-muted-foreground bg-muted", label: "System" },
};

function getNavigationAction(message: InboxMessageType) {
  const route = message.action_data?.route;
  if (message.action_type !== "navigate" || typeof route !== "string" || !route.startsWith("/") || route.startsWith("//") || route.includes("\\") || /[\u0000-\u001f]/.test(route)) return null;

  // Existing Play Together notifications already store the proposal ID in the event key.
  const eventKey = message.metadata?.event_key;
  const proposalId = typeof eventKey === "string"
    ? /^support_tour_proposals:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}):/i.exec(eventKey)?.[1]
    : undefined;
  if (proposalId && route.startsWith("/gig-booking?")) {
    const params = new URLSearchParams(route.slice("/gig-booking?".length));
    if (params.get("tab") === "play-together" && params.get("section") === "offers" && params.get("bandId")) {
      params.set("proposalId", proposalId.toLowerCase());
      return { route: `/gig-booking?${params}`, label: "Review tour proposal" };
    }
  }

  return { route, label: "View Details" };
}

export function InboxMessage({ message, onMarkAsRead, onArchive, onDelete }: InboxMessageProps) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const { respondToInvitation } = useCollaborationInvites();
  const resolveAbsence = useGigAbsenceDecision();

  const navigationAction = getNavigationAction(message);
  const config = categoryConfig[message.category] ?? categoryConfig.system;
  const Icon = config.icon;

  const handleClick = () => {
    if (!message.is_read) {
      onMarkAsRead(message.id);
    }
  };

  const handleAction = () => {
    handleClick();
    
    if (navigationAction) navigate(navigationAction.route);
  };

  const collaborationId =
    message.action_type === "collaboration_invite" && typeof message.action_data?.collaborationId === "string"
      ? (message.action_data.collaborationId as string)
      : null;

  const absenceGigId =
    message.action_type === "gig_absence_decision" && typeof message.action_data?.gigId === "string"
      ? (message.action_data.gigId as string)
      : null;

  const handleInviteResponse = (accept: boolean) => {
    if (!collaborationId) return;
    respondToInvitation.mutate(
      { collaborationId, accept },
      {
        onSuccess: () => {
          onMarkAsRead(message.id);
          onArchive(message.id);
        },
      },
    );
  };

  const handleAbsenceDecision = (decision: "perform" | "cancel") => {
    if (!absenceGigId) return;
    resolveAbsence.mutate(
      { gigId: absenceGigId, decision },
      {
        onSuccess: () => {
          onMarkAsRead(message.id);
          onArchive(message.id);
        },
      },
    );
  };


  const timeAgo = formatDistanceToNow(new Date(message.created_at), { addSuffix: true });

  return (
    <Card 
      className={cn(
        "transition-colors", uiV2Class && "rm-game-panel min-w-0 rounded-md",
        !message.is_read && "border-l-4 border-l-primary bg-primary/5"
      )}
    >
      <CardContent className={uiV2Class ? "p-2.5" : "p-4"}>
        <div className="flex items-start gap-3">
          {/* Category Icon */}
          <div className={cn("p-2 rounded-lg shrink-0", config.colorClass)}>
            <Icon className="h-5 w-5" />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                {config.label}
              </Badge>
              {message.priority === 'urgent' && (
                <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                  Urgent
                </Badge>
              )}
              {message.priority === 'high' && (
                <Badge variant="default" className="text-[10px] px-1.5 py-0 bg-warning text-warning-foreground">
                  Important
                </Badge>
              )}
              {!message.is_read && (
                <Circle className="h-2 w-2 fill-primary text-primary" />
              )}
              <span className="text-xs text-muted-foreground ml-auto shrink-0">
                {timeAgo}
              </span>
            </div>

            <h4 className={cn(
              "font-medium text-sm mb-1 break-words",
              !message.is_read && "font-semibold"
            )}>
              {message.title}
            </h4>

            <p className={cn("text-sm text-muted-foreground whitespace-pre-wrap break-words", !expanded && "line-clamp-2")}>
              {message.message}
            </p>

            <Button size="sm" variant="ghost" className="mt-1 h-7 px-1 text-xs" aria-expanded={expanded} onClick={() => { setExpanded(!expanded); if (!expanded) handleClick(); }}>{expanded ? "Show less" : "Read message"}</Button>
            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {navigationAction && (
                <Button 
                  size="sm" 
                  variant="default"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAction();
                  }}
                  className="h-7 text-xs"
                >
                  {navigationAction.label}
                  <ChevronRight className="h-3 w-3 ml-1" />
                </Button>
              )}

              {absenceGigId && (
                <>
                  <Button
                    size="sm"
                    variant="default"
                    className="h-7 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAbsenceDecision("perform");
                    }}
                    disabled={resolveAbsence.isPending}
                  >
                    Perform without them
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-7 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAbsenceDecision("cancel");
                    }}
                    disabled={resolveAbsence.isPending}
                  >
                    Pull the gig
                  </Button>
                </>
              )}

              {message.action_type === "collaboration_invite" && collaborationId && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleInviteResponse(false);
                    }}
                    disabled={respondToInvitation.isPending}
                  >
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    variant="default"
                    className="h-7 text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleInviteResponse(true);
                    }}
                    disabled={respondToInvitation.isPending}
                  >
                    Accept
                  </Button>
                </>
              )}

              <div className="flex items-center gap-1 ml-auto">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={(e) => {
                    e.stopPropagation();
                    onArchive(message.id);
                  }}
                  title="Archive"
                  aria-label="Archive message"
                >
                  <Archive className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(message.id);
                  }}
                  title="Delete"
                  aria-label="Delete message"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
