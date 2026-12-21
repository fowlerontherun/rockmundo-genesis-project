type RecordedAward = { prize_cash: number; prize_xp: number; prize_fame: number };

/** Display only recorded awards. Prize tiers and claim status are server-owned. */
export function prizeLabel(ticket: RecordedAward) {
  const parts: string[] = [];
  if (ticket.prize_cash > 0) parts.push(`$${ticket.prize_cash.toLocaleString()}`);
  if (ticket.prize_xp > 0) parts.push(`${ticket.prize_xp} XP`);
  if (ticket.prize_fame > 0) parts.push(`${ticket.prize_fame} Fame`);
  return parts.join(" + ");
}
