import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CharacterPortrait } from "@/components/game-art/GameArtwork";
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useTwaaterReactions } from "@/hooks/useTwaaterReactions";
import { useTwaaterReplyActions } from "@/hooks/useTwaaterReplies";
import { useTwaaterBookmarkState } from "@/hooks/useTwaaterBookmarks";
import { TwaatPoll } from "./TwaatPoll";
import { QuotedTwaat } from "./QuotedTwaat";
import { LinkedContentEmbed } from "./LinkedContentEmbed";
import { VerifiedBadge } from "./VerifiedBadge";
import { PromoteTwaatDialog } from "./PromoteTwaatDialog";
import { TwaatReportDialog } from "./TwaatReportDialog";
import { Heart, MessageCircle, Repeat2, Bookmark, BookmarkCheck, Quote, Rocket } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTwaaterRuntimeConfig, type TwaaterRuntimeConfig } from "@/hooks/useTwaaterRuntimeConfig";

interface PollVote {
  id: string;
  poll_id: string;
  option_id: string;
  account_id: string;
}

interface TwaatCardProps {
  twaat: any;
  viewerAccountId?: string;
  preloadedPollVote?: PollVote | null;
}

interface TwaatCardViewProps extends TwaatCardProps {
  config: TwaaterRuntimeConfig;
  bookmarked: boolean;
  liked: boolean;
  retwaated: boolean;
  toggleLike: (input: { twaatId: string; accountId: string }) => void;
  toggleRetwaat: (input: { twaatId: string; accountId: string }) => void;
  toggleBookmark: (input: { twaatId: string }) => void;
  postReplyAsync: (input: { accountId: string; body: string }) => Promise<unknown>;
  isPosting: boolean;
  isBookmarkPending?: boolean;
  isReactionPending?: boolean;
}

export const TwaatCard = ({ twaat, viewerAccountId, preloadedPollVote }: TwaatCardProps) => {
  const reactions = useTwaaterReactions(viewerAccountId, twaat?.id ? [twaat.id] : []);
  const replyActions = useTwaaterReplyActions();
  const bookmarks = useTwaaterBookmarkState(viewerAccountId);
  const { config } = useTwaaterRuntimeConfig();

  return (
    <TwaatCardView
      twaat={twaat}
      viewerAccountId={viewerAccountId}
      preloadedPollVote={preloadedPollVote}
      config={config}
      bookmarked={bookmarks.isBookmarked(twaat.id)}
      liked={reactions.isLiked(twaat.id)}
      retwaated={reactions.isRetwaated(twaat.id)}
      toggleLike={reactions.toggleLike}
      toggleRetwaat={reactions.toggleRetwaat}
      toggleBookmark={bookmarks.toggleBookmark}
      postReplyAsync={({ accountId, body }) =>
        replyActions.postReplyAsync({ twaatId: twaat.id, accountId, body })
      }
      isPosting={replyActions.isPosting}
      isBookmarkPending={bookmarks.isBookmarkPending}
      isReactionPending={reactions.isReactionPending}
    />
  );
};

export const TwaatCardView = ({
  twaat,
  viewerAccountId,
  preloadedPollVote,
  config,
  bookmarked,
  liked,
  retwaated,
  toggleLike,
  toggleRetwaat,
  toggleBookmark,
  postReplyAsync,
  isPosting,
  isBookmarkPending = false,
  isReactionPending = false,
}: TwaatCardViewProps) => {
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyBody, setReplyBody] = useState("");
  const navigate = useNavigate();
  const account = twaat?.account ?? null;
  const accountHandle = typeof account?.handle === "string" && account.handle.trim() ? account.handle : null;
  const accountDisplayName = typeof account?.display_name === "string" && account.display_name.trim()
    ? account.display_name
    : "Deleted account";
  const viewerSuffix = viewerAccountId ? `?account=${encodeURIComponent(viewerAccountId)}` : "";
  const createdAt = twaat?.created_at ? new Date(twaat.created_at) : null;
  const hasValidCreatedAt = Boolean(createdAt && !Number.isNaN(createdAt.getTime()));
  const body = typeof twaat?.body === "string" ? twaat.body : "";

  const handleReply = async () => {
    if (!replyBody.trim() || !viewerAccountId) return;
    try {
      await postReplyAsync({ accountId: viewerAccountId, body: replyBody.trim() });
      setReplyBody("");
      setShowReplyBox(false);
    } catch {
      // The mutation displays the error. Keep the draft intact so it can be retried.
    }
  };

  const makeHashtagsClickable = (text: string) => {
    const parts = text.split(/(#\w+)/g);
    return parts.map((part, i) => {
      if (config.hashtagsEnabled && part.startsWith("#")) {
        const hashtag = part.slice(1);
        return (
          <span key={i} onClick={(e) => { e.stopPropagation(); navigate(`/twaater/tag/${hashtag}${viewerSuffix}`); }} className="text-[hsl(var(--twaater-purple))] hover:underline cursor-pointer">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  const makeMentionsClickable = (text: string) => {
    const parts = text.split(/(@\w+)/g);
    return parts.map((part, i) => {
      if (part.startsWith("@")) {
        const handle = part.slice(1);
        return (
          <span key={i} onClick={(e) => { e.stopPropagation(); navigate(`/twaater/${handle}${viewerSuffix}`); }} className="text-[hsl(var(--twaater-purple))] hover:underline cursor-pointer">
            {part}
          </span>
        );
      }
      if (part.includes("#")) return <span key={i}>{makeHashtagsClickable(part)}</span>;
      return part;
    });
  };

  const isOwn = viewerAccountId && account?.id === viewerAccountId;
  const isPromoted = twaat.is_promoted && twaat.promoted_until && new Date(twaat.promoted_until) > new Date();

  return (
    <Card
      className={uiV2Class ? "min-w-0 rounded-md p-2.5 border-[hsl(var(--twaater-border))] hover:bg-[hsl(var(--twaater-hover))]" : "p-4 border-[hsl(var(--twaater-border))] hover:bg-[hsl(var(--twaater-hover))] transition-colors"}
      style={{ backgroundColor: "hsl(var(--twaater-card))" }}
    >
      <div className="flex items-start gap-3">
        {uiV2Class && <CharacterPortrait id={account?.id} name={accountDisplayName} src={typeof account?.avatar_url === "string" ? account.avatar_url : null} className="h-9 w-9 shrink-0 rounded-md" />}
        <div className="flex-1 min-w-0">
          {isPromoted && (
            <div className="flex items-center gap-1 text-xs text-amber-500 mb-1">
              <Rocket className="h-3 w-3" /> Promoted
            </div>
          )}
          <div className={uiV2Class ? "flex flex-wrap items-center gap-1.5 mb-1" : "flex items-center gap-2 mb-2"}>
            <span
              className={accountHandle ? "font-semibold cursor-pointer hover:underline" : "font-semibold text-muted-foreground"}
              onClick={() => accountHandle && navigate(`/twaater/${accountHandle}${viewerSuffix}`)}
            >
              {accountDisplayName}
            </span>
            {account?.verified && config.verifiedBadgesEnabled && <VerifiedBadge accountId={account.id} />}
            {accountHandle && <span className="text-muted-foreground text-sm">@{accountHandle}</span>}
            {hasValidCreatedAt && <span className="text-muted-foreground text-sm">·</span>}
            {hasValidCreatedAt && <span className="text-muted-foreground text-sm">{formatDistanceToNow(createdAt!, { addSuffix: true })}</span>}
          </div>

          <p className="text-sm mt-1 whitespace-pre-wrap break-words">{makeMentionsClickable(body)}</p>

          {twaat.linked_type && twaat.linked_id && (
            <LinkedContentEmbed linkedType={twaat.linked_type} linkedId={twaat.linked_id} />
          )}

          {twaat.media_url && twaat.media_type === "video" && (
            <video
              src={twaat.media_url}
              controls
              preload="metadata"
              className="mt-3 rounded-lg max-h-96 w-full border border-[hsl(var(--twaater-border))]"
            />
          )}
          {twaat.media_url && twaat.media_type !== "video" && (
            <img
              src={twaat.media_url}
              alt="Twaat media"
              className="mt-3 rounded-lg max-h-96 object-cover border border-[hsl(var(--twaater-border))]"
            />
          )}
          {twaat.quoted_twaat_id && twaat.quoted_twaat && <QuotedTwaat twaat={twaat.quoted_twaat} />}
          <TwaatPoll
            twaatId={twaat.id}
            accountId={viewerAccountId}
            preloadedPoll={twaat.poll}
            preloadedUserVote={preloadedPollVote}
          />

          <div className="flex items-center gap-4 mt-3">
            <Button variant="ghost" size="sm" onClick={() => setShowReplyBox(!showReplyBox)} disabled={!viewerAccountId} className="hover:text-[hsl(var(--twaater-purple))]">
              <MessageCircle className="h-4 w-4" />
              <span className="ml-1">{twaat.metrics?.replies || 0}</span>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!viewerAccountId || isReactionPending}
                  className={retwaated ? "text-green-500 hover:text-green-500" : "hover:text-green-500"}
                >
                  <Repeat2 className={`h-4 w-4 ${retwaated ? "fill-current" : ""}`} />
                  <span className="ml-1">{twaat.metrics?.retwaats || 0}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => toggleRetwaat({ twaatId: twaat.id, accountId: viewerAccountId! })}>
                  <Repeat2 className="h-4 w-4 mr-2" />Retwaat
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => { sessionStorage.setItem("quoteTwaat", JSON.stringify(twaat)); navigate(`/twaater${viewerSuffix}`); }}>
                  <Quote className="h-4 w-4 mr-2" />Quote Twaat
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => toggleLike({ twaatId: twaat.id, accountId: viewerAccountId! })}
              disabled={!viewerAccountId || isReactionPending}
              className={liked ? "text-red-500 hover:text-red-500" : "hover:text-red-500"}
            >
              <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
              <span className="ml-1">{twaat.metrics?.likes || 0}</span>
            </Button>

            <Button variant="ghost" size="sm" onClick={() => toggleBookmark({ twaatId: twaat.id })} disabled={!viewerAccountId || isBookmarkPending} className="hover:text-[hsl(var(--twaater-purple))]">
              {bookmarked ? <BookmarkCheck className="h-4 w-4 text-[hsl(var(--twaater-purple))]" /> : <Bookmark className="h-4 w-4" />}
            </Button>

            {!isOwn && viewerAccountId && account?.id && (
              <TwaatReportDialog
                twaatId={twaat.id}
                accountId={account.id}
                viewerAccountId={viewerAccountId}
              />
            )}

            {isOwn && !isPromoted && <PromoteTwaatDialog twaatId={twaat.id} />}
          </div>

          {showReplyBox && (
            <div className="mt-3 space-y-2">
              <Textarea value={replyBody} onChange={(e) => setReplyBody(e.target.value)} placeholder="Post your reply..." rows={3} className="bg-[hsl(var(--twaater-bg))]" />
              <div className="flex gap-2">
                <Button onClick={handleReply} disabled={isPosting || !replyBody.trim()} size="sm" style={{ backgroundColor: "hsl(var(--twaater-purple))" }}>Reply</Button>
                <Button onClick={() => setShowReplyBox(false)} variant="outline" size="sm">Cancel</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
