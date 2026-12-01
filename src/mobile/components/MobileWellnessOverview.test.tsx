import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MobileWellnessOverview, recordedVital } from "./MobileWellnessOverview";

const profile = { id: "a", health: 85, energy: 20, mood: 70, stress: 80, fame: 100 };

describe("mobile character wellness", () => {
  it("uses recorded core values and the shared wellness thresholds", () => {
    render(<MobileWellnessOverview profile={profile} profileId="a" loading={false} onRecovery={vi.fn()} />);
    expect(screen.getByRole("meter", { name: "Health" })).toHaveAttribute("aria-valuenow", "85");
    expect(screen.getByRole("meter", { name: "Energy" })).toHaveAttribute("aria-valuenow", "20");
    expect(screen.getByText("Excellent")).toBeInTheDocument();
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText("Critical (lower is better)")).toBeInTheDocument();
  });
  it("does not invent missing, invalid or out-of-range stats", () => {
    expect([null, undefined, NaN, Infinity, -1, 101, "50"].map(recordedVital)).toEqual(Array(7).fill(null));
    expect(recordedVital(0)).toBe(0);
    render(<MobileWellnessOverview profile={{ ...profile, energy: null }} profileId="a" loading={false} onRecovery={vi.fn()} />);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
    expect(screen.queryByRole("meter", { name: "Energy" })).not.toBeInTheDocument();
  });
  it("preserves the existing fame unlock for stress", () => {
    render(<MobileWellnessOverview profile={{ ...profile, fame: 99 }} profileId="a" loading={false} onRecovery={vi.fn()} />);
    expect(screen.queryByRole("meter", { name: "Stress" })).not.toBeInTheDocument();
  });
  it("does not display a prior character's vitals during a switch", () => {
    const onRecovery = vi.fn();
    const { rerender } = render(<MobileWellnessOverview profile={profile} profileId="b" loading={false} onRecovery={onRecovery} />);
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plan recovery time" })).not.toBeInTheDocument();
    rerender(<MobileWellnessOverview profile={profile} profileId="a" loading={true} onRecovery={onRecovery} />);
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(onRecovery).not.toHaveBeenCalled();
  });
  it("opens recovery planning only after an explicit tap", async () => {
    const onRecovery = vi.fn();
    const user = userEvent.setup();
    render(<MobileWellnessOverview profile={profile} profileId="a" loading={false} onRecovery={onRecovery} />);
    expect(onRecovery).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Plan recovery time" }));
    expect(onRecovery).toHaveBeenCalledTimes(1);
  });
});
