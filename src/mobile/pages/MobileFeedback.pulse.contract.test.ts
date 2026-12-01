import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const mobileFeedback = readFileSync("src/mobile/pages/MobileFeedback.tsx", "utf8");
const pulseCard = readFileSync("src/features/player-feedback-pulse/PlayerFeedbackPulseCard.tsx", "utf8");

describe("Mobile Companion weekly feedback", () => {
  it("reuses the authenticated one-tap pulse before detailed feedback", () => {
    expect(mobileFeedback).toContain('import { useAuth } from "@/hooks/use-auth-context";');
    expect(mobileFeedback).toContain('import { PlayerFeedbackPulseCard } from "@/features/player-feedback-pulse/PlayerFeedbackPulseCard";');
    expect(mobileFeedback).toContain('<PlayerFeedbackPulseCard userId={user?.id} />');
    expect(mobileFeedback.indexOf("<PlayerFeedbackPulseCard")).toBeLessThan(mobileFeedback.indexOf('<MobileSectionCard title="Tell us more"'));
  });

  it("preserves the detailed bug-report form and makes pulse buttons touch-friendly", () => {
    expect(mobileFeedback).toContain('supabase.from("bug_reports").insert');
    expect(mobileFeedback).toContain('minLength={10}');
    expect(pulseCard).toContain('className="grid grid-cols-2 gap-2 lg:grid-cols-4"');
    expect(pulseCard).toContain('className="h-auto min-h-11 whitespace-normal text-left"');
  });
});
