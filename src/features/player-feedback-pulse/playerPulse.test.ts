import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PLAYER_PULSE_CHOICES, playerPulseDismissKey, playerPulseLabel } from "./playerPulse";

describe("weekly player feedback pulse", () => {
  it("offers distinct, clearly named one-tap answers including VIP and positive feedback", () => {
    const choices = PLAYER_PULSE_CHOICES.map((option) => option.value);
    expect(new Set(choices).size).toBe(choices.length);
    expect(choices).toContain("better_vip");
    expect(choices).toContain("more_players");
    expect(choices).toContain("all_good");
    expect(playerPulseLabel("more_players")).toBe("More active players");
    expect(playerPulseLabel("unexpected")).toBe("Other");
  });

  it("scopes dismissal to one account and one weekly prompt", () => {
    expect(playerPulseDismissKey("player-a", "2026-11-30")).not.toBe(
      playerPulseDismissKey("player-b", "2026-11-30"),
    );
    expect(playerPulseDismissKey("player-a", "2026-11-30")).not.toBe(
      playerPulseDismissKey("player-a", "2026-12-07"),
    );
  });

  it("limits weekly submissions and exposes only aggregate results to admins", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "supabase/migrations/20261130203538_weekly_player_feedback_pulse.sql"),
      "utf8",
    );
    expect(sql).toContain("unique (user_id, week_start)");
    expect(sql).toContain("on conflict (user_id, week_start) do nothing");
    expect(sql).toContain("auth.uid()");
    expect(sql).toContain("public.has_role(v_user_id, 'admin'::public.app_role)");
    expect(sql).toContain("revoke all on public.player_feedback_pulses from public, anon, authenticated");
    expect(sql).toContain("grant execute on function public.submit_player_feedback_pulse(text) to authenticated");
    for (const choice of PLAYER_PULSE_CHOICES) {
      expect(sql).toContain(`'${choice.value}'`);
    }
    expect(sql).not.toMatch(/\b(ip_address|user_email|free_text)\b/);
  });
});
