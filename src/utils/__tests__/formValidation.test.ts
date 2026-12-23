import { describe, expect, it, vi } from "vitest";
import {
  validateDurationHours,
  validateFutureOrTodayDate,
  validateRequired,
  getErrorMessage,
} from "../formValidation";

describe("form validation helpers", () => {
  it("validates required strings consistently", () => {
    expect(validateRequired("Rock Stars", "Band name")).toEqual({
      valid: true,
    });
    expect(validateRequired("   ", "Band name")).toEqual({
      valid: false,
      message: "Band name is required.",
    });
  });

  it("validates durations with friendly messages", () => {
    expect(validateDurationHours(2, 1, 6)).toEqual({ valid: true });
    expect(validateDurationHours(0, 1, 6).message).toBe(
      "Duration must be at least 1 hour.",
    );
    expect(validateDurationHours(8, 1, 6).message).toBe(
      "Duration cannot be more than 6 hours.",
    );
    expect(validateDurationHours("nope").message).toBe(
      "Choose a valid duration.",
    );
  });

  it("validates date selections against past days", () => {
    // The date picker and the validator compare local calendar days, not UTC dates.
    vi.setSystemTime(new Date(2026, 6, 9, 12));
    try {
      expect(validateFutureOrTodayDate(new Date(2026, 6, 9, 0))).toEqual({ valid: true });
      expect(validateFutureOrTodayDate(new Date(2026, 6, 8, 23, 59)).message).toBe("Date cannot be in the past.");
      expect(validateFutureOrTodayDate(new Date(2026, 6, 10, 0))).toEqual({ valid: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it("normalizes API error messages", () => {
    expect(getErrorMessage({ message: "Supabase failed" })).toBe(
      "Supabase failed",
    );
    expect(getErrorMessage(null, "Fallback")).toBe("Fallback");
  });
});
