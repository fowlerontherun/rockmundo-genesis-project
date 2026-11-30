export const PLAYER_PULSE_CHOICES = [
  { value: "more_players", label: "More active players" },
  { value: "clearer_goals", label: "Clearer things to do" },
  { value: "faster_progress", label: "Faster progression" },
  { value: "fix_bugs", label: "Fewer bugs" },
  { value: "better_vip", label: "More worthwhile VIP" },
  { value: "more_creativity", label: "More creative activities" },
  { value: "all_good", label: "I'm enjoying it" },
  { value: "other", label: "Something else" },
] as const;

export type PlayerPulseAnswer = typeof PLAYER_PULSE_CHOICES[number]["value"];

export function playerPulseLabel(answer: string): string {
  return PLAYER_PULSE_CHOICES.find((choice) => choice.value === answer)?.label ?? "Other";
}

export function playerPulseDismissKey(userId: string, weekStart: string): string {
  return `rockmundo:feedback-pulse:dismissed:${userId}:${weekStart}`;
}
