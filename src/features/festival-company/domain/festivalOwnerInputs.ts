/** Reject financial input rather than silently sending a different amount. */
export function parseFestivalFee(value: string): number | null {
  const text = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const minor = Number(whole + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor >= 0 ? minor : null;
}

/** Use integer digits for the editable value, even near the safe integer limit. */
export function festivalFeeInput(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return "";
  const digits = String(minor).padStart(3, "0");
  return digits.slice(0, -2) + "." + digits.slice(-2);
}

export function parseFestivalCapacity(value: string, maximum: number): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const capacity = Number(value);
  return Number.isSafeInteger(capacity) && capacity >= 0 && capacity <= maximum ? capacity : null;
}