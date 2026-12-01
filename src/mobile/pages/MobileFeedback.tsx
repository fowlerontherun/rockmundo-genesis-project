import { useState, type FormEvent } from "react";
import { ArrowLeft, MessageCircleHeart, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth-context";
import { PlayerFeedbackPulseCard } from "@/features/player-feedback-pulse/PlayerFeedbackPulseCard";
import { MobilePageShell, MobileSectionCard, MobileSectionHeader } from "../components/MobilePrimitives";

const feedbackKinds = [
  { value: "idea", label: "Suggestion", category: "other", severity: "low" },
  { value: "confusing", label: "Confusing screen", category: "ui", severity: "low" },
  { value: "broken", label: "Something is broken", category: "gameplay", severity: "medium" },
  { value: "slow", label: "Slow page", category: "performance", severity: "medium" },
] as const;

const screens = [
  { value: "schedule", label: "Schedule" }, { value: "inbox", label: "Inbox" },
  { value: "chat", label: "Chat" }, { value: "progression", label: "XP / AP" },
  { value: "education", label: "Education" }, { value: "festivals", label: "Festivals" },
  { value: "other", label: "General feedback" },
] as const;

export default function MobileFeedback() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [kind, setKind] = useState<(typeof feedbackKinds)[number]["value"]>("idea");
  const [screen, setScreen] = useState<(typeof screens)[number]["value"]>("other");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || comment.trim().length < 10) return;
    setSubmitting(true);
    const selectedKind = feedbackKinds.find((item) => item.value === kind)!;
    const screenRoute = screen === "other" || screen === "schedule" ? "/mobile" : `/mobile/${screen}`;
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("Please sign in before submitting feedback.");
      // Reuse the existing triage table/admin queue; no new feedback data store.
      const { error } = await supabase.from("bug_reports").insert({
        user_id: user.id,
        page_url: `${window.location.origin}${screenRoute}`,
        category: selectedKind.category,
        severity: selectedKind.severity,
        title: `Mobile feedback: ${selectedKind.label}`,
        description: `Screen: ${screens.find((item) => item.value === screen)?.label}\n\n${comment.trim()}`,
        steps_to_reproduce: null,
        user_agent: navigator.userAgent,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
      });
      if (error) throw error;
      setSubmitted(true);
      setComment("");
      toast.success("Thanks for helping improve RockMundo!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Feedback could not be sent.");
    } finally {
      setSubmitting(false);
    }
  };

  return <MobilePageShell>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="min-h-11 min-w-11" aria-label="Back to schedule" onClick={() => navigate("/mobile")}>
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <MobileSectionHeader eyebrow="Mobile Companion" title="Your feedback" description="A quick way to tell us what's working or what to improve." />
    </div>
    <PlayerFeedbackPulseCard userId={user?.id} />
    <MobileSectionCard title="Tell us more" subtitle="Describe a specific idea, confusing screen, or issue. Your comments go to the existing feedback queue.">
      {submitted ? <div role="status" className="space-y-3 rounded-xl bg-primary/5 p-4">
        <div className="flex items-center gap-2 font-medium"><MessageCircleHeart className="h-5 w-5" />Thanks for your feedback!</div>
        <Button variant="outline" className="min-h-11 w-full" onClick={() => setSubmitted(false)}>Send more feedback</Button>
      </div> : <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <label className="block space-y-1 text-sm font-medium">What would you like to tell us?
          <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)} className="min-h-11 w-full rounded-xl border bg-background px-3">
            {feedbackKinds.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm font-medium">Which area?
          <select value={screen} onChange={(event) => setScreen(event.target.value as typeof screen)} className="min-h-11 w-full rounded-xl border bg-background px-3">
            {screens.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm font-medium">Your feedback
          <Textarea required minLength={10} maxLength={2000} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="What's confusing, broken, or worth adding?" rows={4} className="mt-1" />
        </label>
        <p className="text-xs text-muted-foreground">Please don't include private messages or personal information. Your browser type and screen size accompany the report to help troubleshoot.</p>
        <Button type="submit" className="min-h-11 w-full" disabled={submitting || comment.trim().length < 10}>
          <Send className="mr-2 h-4 w-4" />{submitting ? "Sending…" : "Send feedback"}
        </Button>
      </form>}
    </MobileSectionCard>
  </MobilePageShell>;
}
