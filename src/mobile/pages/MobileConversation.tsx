import { uiV2Class } from "@/config/uiV2";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useFriendships } from "@/features/relationships/hooks/useFriendships";
import { DirectMessageThread } from "@/features/social-hub/components/DirectMessageThread";
import { MobilePageShell, MobileSectionHeader } from "../components/MobilePrimitives";

/** A single friend conversation, using the same protected messaging hooks as desktop. */
export default function MobileConversation() {
  const navigate = useNavigate();
  const { friendProfileId } = useParams();
  const { profileId } = useActiveProfile();
  const { friendships, loading } = useFriendships(profileId);
  const friend = friendships.find((entry) =>
    entry.friendship.status === "accepted" && entry.otherProfile?.id === friendProfileId,
  )?.otherProfile;

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to friends chat" onClick={() => navigate("/mobile/chat?room=friends")}>
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <MobileSectionHeader eyebrow="Friends" title="Direct message" description="Keep in touch with your friends." />
    </div>
    {loading ? <p role="status" className="p-3 text-sm text-muted-foreground">Loading friend…</p>
      : !profileId || !friend ? <p role="alert" className="rounded-xl border p-4 text-sm">This friend conversation is not available to your current character.</p>
      : <div className={uiV2Class ? "rm-mobile-conversation min-h-[260px] overflow-hidden rounded-lg border" : "h-[60dvh] min-h-[340px] overflow-hidden rounded-xl border"}>
        <DirectMessageThread
          compact
          myProfileId={profileId}
          otherProfileId={friend.id}
          otherDisplayName={friend.display_name ?? friend.username ?? "Friend"}
        />
      </div>}
  </MobilePageShell>;
}
