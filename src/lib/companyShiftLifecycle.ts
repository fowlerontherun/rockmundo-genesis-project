export type ShiftSchedule = { starts_at: string | null; expires_at: string | null; duration_hours: number; status: string; slots_filled: number; slots_total: number };
export type ShiftClaim = { status: string; claimed_at?: string | null; completed_at?: string | null };
export type ShiftAction = "claim" | "complete" | "retry" | "waiting" | "review" | "closed" | "paid";

export function getCompanyShiftAction(shift: ShiftSchedule, claim: ShiftClaim | undefined, now = Date.now()): ShiftAction {
  if (claim?.status === "completed") return "paid";
  if (claim && !["claimed", "unpaid"].includes(claim.status)) return "closed";
  const start = shift.starts_at ? Date.parse(shift.starts_at) : NaN;
  const expiry = shift.expires_at ? Date.parse(shift.expires_at) : NaN;
  const end = start + Number(shift.duration_hours) * 3600000;
  const valid = Number.isFinite(start) && Number.isFinite(expiry) && Number.isFinite(end) && end > start && end <= expiry;
  if (!valid) return claim ? "review" : "closed";
  if (!claim) return shift.status === "open" && now < start && shift.slots_filled < shift.slots_total ? "claim" : "closed";
  const claimed = claim.claimed_at ? Date.parse(claim.claimed_at) : NaN;
  if (!Number.isFinite(claimed) || claimed >= start || !["open","full","completed","expired"].includes(shift.status)) return "review";
  if (claim.status === "unpaid") {
    const attempted = claim.completed_at ? Date.parse(claim.completed_at) : NaN;
    return Number.isFinite(attempted) && attempted >= end && attempted <= expiry && now >= end ? "retry" : "review";
  }
  if (now > expiry) return "review";
  return now < end ? "waiting" : "complete";
}
