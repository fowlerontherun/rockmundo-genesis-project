export interface FundingBalanceSnapshot {
  currencyCode: string;
  sourceBalanceMinor: number;
  amountMinor: number;
  resultingSourceBalanceMinor: number;
  treasuryBalanceMinor: number;
  resultingTreasuryBalanceMinor: number;
  treasuryWillBeCreated: boolean;
}

export const MAX_FUNDING_PREVIEW_AGE_MS = 120_000;

/** Reconfirm a live server preview before spending; never trust a cached browser balance. */
export function fundingPreviewStillCurrent(
  oldPreview: FundingBalanceSnapshot,
  currentPreview: FundingBalanceSnapshot,
  previewedAt: number | null,
  now: number,
): boolean {
  return previewedAt !== null &&
    Number.isFinite(previewedAt) &&
    now >= previewedAt &&
    now - previewedAt <= MAX_FUNDING_PREVIEW_AGE_MS &&
    oldPreview.currencyCode === currentPreview.currencyCode &&
    oldPreview.amountMinor === currentPreview.amountMinor &&
    oldPreview.sourceBalanceMinor === currentPreview.sourceBalanceMinor &&
    oldPreview.treasuryBalanceMinor === currentPreview.treasuryBalanceMinor &&
    oldPreview.resultingSourceBalanceMinor === currentPreview.resultingSourceBalanceMinor &&
    oldPreview.resultingTreasuryBalanceMinor === currentPreview.resultingTreasuryBalanceMinor &&
    oldPreview.treasuryWillBeCreated === currentPreview.treasuryWillBeCreated;
}

/** Check the RPC response against the requested transfer before showing or refreshing it. */
export function matchesFundingRequest(
  value: unknown,
  currency: string,
  amount: number | null,
): value is FundingBalanceSnapshot & { sourceDisplay: string } {
  const preview = value as FundingBalanceSnapshot & { sourceDisplay?: unknown };
  if (!preview || typeof preview.sourceDisplay !== "string" || typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency) ||
      preview.currencyCode !== currency || amount === null || amount <= 0 ||
      preview.amountMinor !== amount || typeof preview.treasuryWillBeCreated !== "boolean") return false;
  const { sourceBalanceMinor, resultingSourceBalanceMinor, treasuryBalanceMinor, resultingTreasuryBalanceMinor } = preview;
  return [amount, sourceBalanceMinor, resultingSourceBalanceMinor, treasuryBalanceMinor, resultingTreasuryBalanceMinor]
    .every(Number.isSafeInteger) &&
    resultingSourceBalanceMinor >= 0 &&
    sourceBalanceMinor - amount === resultingSourceBalanceMinor &&
    treasuryBalanceMinor + amount === resultingTreasuryBalanceMinor &&
    (!preview.treasuryWillBeCreated || treasuryBalanceMinor === 0);
}
