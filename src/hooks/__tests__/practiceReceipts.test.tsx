import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { practiceCompletionResult } from "../../../supabase/functions/_shared/scheduledCompletionGuards";
import { usePracticeSkill } from "../useSkillPractice";

const { rpc, success } = vi.hoisted(() => ({ rpc: vi.fn(), success: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: "account" } } }) }, rpc,
} }));
vi.mock("@/services/profileService", () => ({ getActiveProfile: async () => ({ id: "active" }) }));
vi.mock("sonner", () => ({ toast: { success, error: vi.fn() } }));

describe("practice booking through reward settlement", () => {
  it("confirms only the requested skill and UTC booking day, including the last daily slot", async () => {
    const client = new QueryClient();
    const hook = renderHook(() => usePracticeSkill({ immediateOnly: true }), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    const input = { skillSlug: "guitar", skillName: "Guitar", expectedProfileId: "active",
      scheduledStart: new Date("2030-06-01T00:30:00+02:00") };
    const receipt = { activity_id: "activity", skill_slug: "guitar", practice_date: "2030-05-31", sessions_remaining: 0 };
    await act(async () => {
      await expect(hook.result.current.mutateAsync({ ...input, expectedProfileId: "other" })).rejects.toThrow(/changed/);
      expect(rpc).not.toHaveBeenCalled();
      for (const data of [null, {}, { ...receipt, skill_slug: "drums" }, { ...receipt, practice_date: "2030-06-01" },
        { ...receipt, activity_id: "" }, { ...receipt, sessions_remaining: -1 }]) {
        rpc.mockResolvedValueOnce({ data });
        await expect(hook.result.current.mutateAsync(input)).rejects.toThrow(/did not confirm/);
      }
      expect(success).not.toHaveBeenCalled();
      rpc.mockResolvedValueOnce({ data: receipt });
      await expect(hook.result.current.mutateAsync(input)).resolves.toMatchObject(receipt);
      expect(success).toHaveBeenCalledTimes(1);
    });
    hook.unmount();
    client.clear();
  });

  it("distinguishes atomic settlement from a ledger replay and rejects missing awards", () => {
    expect(practiceCompletionResult({ already_rewarded: false, xp_awarded: 6 })).toBe("settled");
    expect(practiceCompletionResult({ already_rewarded: true, xp_awarded: 5 })).toBe("replay");
    for (const value of [null, {}, { xp_awarded: 5 }, { already_rewarded: true, xp_awarded: 0 },
      { already_rewarded: false, xp_awarded: 5, success: false }]) {
      expect(() => practiceCompletionResult(value)).toThrow(/not confirmed/);
    }
  });
});
