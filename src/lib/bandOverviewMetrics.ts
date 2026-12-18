// Overview values come from the selected band's existing stored snapshot.
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
export function bandOverviewMetrics(band: {
  fame?: unknown; weekly_fans?: unknown; chemistry_level?: unknown;
  band_balance?: unknown; performance_count?: unknown; max_members?: unknown;
}, members: readonly { member_status?: string | null }[] | null) {
  const number = (value: unknown) => isNumber(value) ? value.toLocaleString() : "Unavailable";
  const activeMembers = members === null ? "Unavailable" : number(members.filter(member => member.member_status === "active").length);
  return {
    members: activeMembers,
    memberDescription: isNumber(band.max_members) ? `Active members · capacity ${number(band.max_members)}` : "Active members",
    fame: number(band.fame),
    weeklyFans: isNumber(band.weekly_fans) ? `Stored weekly fans: ${number(band.weekly_fans)}` : "Audience and reputation",
    chemistry: number(band.chemistry_level),
    balance: isNumber(band.band_balance) ? new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(band.band_balance) : "Unavailable",
    performances: number(band.performance_count),
  };
}
