export function formatCollaborationFee(minor: number, code?: string) {
  const currency = code?.trim().toUpperCase();
  const amount = (minor / 100).toFixed(2);
  return currency && /^[A-Z]{3}$/.test(currency)
    ? `${currency} ${amount}`
    : `${amount} (currency unavailable)`;
}
